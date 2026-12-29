/* أداة ترحيل ملف المتجر القديم (store.json / نسخة منه) إلى PostgreSQL.
   - قابلة لإعادة التشغيل بأمان: تعيد استعمال نفس المتجر والمعرّفات وروابط /c/.
   - لا تحذف الملف القديم، ولا تنسخ shopKey/codKey/shopPinHash إلى القاعدة.
   - تأخذ نسخة احتياطية منطقية قبل أي كتابة عند --apply.
   - للاختبار المعزول: اضبط PGSCHEMA على مخطط منفصل (انظر tests/legacy-migration.js).

   تشغيل:
     MIGRATE_EMAIL=owner@example.com MIGRATE_PASSWORD=... node scripts/migrate-legacy.js <store.json> --apply
     بلا --apply: فحص ومقارنة فقط دون كتابة. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { Pool } = require('pg');
const { inspect } = require('./export-store');
const auth = require('../auth');
const ord = require('../db/orders');
const { migrate } = require('../db/migrate');

function loadEnv() {
  const f = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

function cleanSettings(s) {
  const out = { ...(s || {}) };
  for (const k of ['shopKey', 'codKey', 'shopKeyHash', 'codKeyHash', 'shopPinHash', 'pinHash']) delete out[k];
  return out;
}
function publicKey() { return crypto.randomBytes(16).toString('hex'); }
function poolOptions() {
  const s = String(process.env.PGSCHEMA || '').trim();
  if (!s) return undefined;
  if (!/^[a-z_][a-z0-9_]{0,60}$/.test(s)) throw new Error('PGSCHEMA غير صالح');
  return `-c search_path=${s},public`;
}

async function run(argv = process.argv.slice(2)) {
  const apply = argv.includes('--apply');
  const input = argv.find(a => !a.startsWith('--') && /\.(json)$/i.test(a));
  const backupIdx = argv.indexOf('--backup-out');
  const backupDir = backupIdx >= 0 && argv[backupIdx + 1]
    ? path.dirname(path.resolve(argv[backupIdx + 1])) : null;
  const backupFile = backupIdx >= 0 && argv[backupIdx + 1]
    ? path.resolve(argv[backupIdx + 1]) : null;
  if (!input) throw new Error('مرّر مسار ملف المتجر القديم (JSON)');
  const raw = fs.readFileSync(input, 'utf8');
  const info = inspect(raw);
  const sourceSha = info.sha256;
  const legacyOrders = info.state.orders;
  const settings = cleanSettings(info.state.settings);
  const shopName = String(settings.shopName || 'متجري').slice(0, 80);
  const lang = info.state.lang === 'fr' ? 'fr' : 'ar';

  console.log('=== فحص ملف المتجر القديم (قبل الترحيل) ===');
  console.log('  الملف:', path.basename(input), '| SHA-256:', sourceSha.slice(0, 16) + '…');
  console.log('  الطلبات:', info.orders, '| معرّفات فريدة:', info.uniqueIds,
    '| رموز تأكيد فريدة:', info.uniqueConfirmTokens, '| نسخة rev:', info.rev, '| demo:', info.demo);
  console.log('  مفاتيح قديمة مكتشفة (لن تُنقل):',
    info.shopKeyLen ? `shopKey(${info.shopKeyLen})` : 'لا', info.codKeyLen ? `codKey(${info.codKeyLen})` : 'لا');

  if (!apply) {
    console.log('\nوضع الفحص فقط: لم تُجرأ أي كتابة. أضف --apply للترحيل.');
    return { apply: false, info };
  }

  const email = String(process.env.MIGRATE_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.MIGRATE_PASSWORD || '');
  const ident = auth.normalizeIdentifier(email);
  if (!ident || ident.kind !== 'email' || password.length < 10) {
    throw new Error('يلزم MIGRATE_EMAIL (بريد صالح) وMIGRATE_PASSWORD (10 أحرف على الأقل) في البيئة');
  }

  // نسخة احتياطية منطقية قبل أي تعديل
  const backupOut = backupFile || path.join(__dirname, '..', '..', '..', 'backups',
    'pre-migration-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  execFileSync(process.execPath, [path.join(__dirname, 'backup.js'), backupOut],
    { stdio: 'pipe', env: { ...process.env } });
  console.log('  نسخة احتياطية قبل الترحيل:', path.basename(backupOut));

  await migrate();
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    options: poolOptions()
  });
  const client = await pool.connect();
  let wsId, created = false, phones, prodMap;
  try {
    await client.query('BEGIN');

    // إعادة التشغيل: نبحث عن المتجر الذي رُحّل من نفس الملف عبر سجل العمليات
    const prev = await client.query(
      `SELECT workspace_id FROM audit_logs
        WHERE action='migration.legacy_completed' AND meta->>'source_sha'=$1
          AND workspace_id IS NOT NULL
        ORDER BY id DESC LIMIT 1`, [sourceSha]
    );
    if (prev.rowCount) {
      const check = await client.query('SELECT id FROM workspaces WHERE id=$1', [prev.rows[0].workspace_id]);
      if (check.rowCount) wsId = check.rows[0].id;
    }

    let userId;
    if (wsId) {
      const owner = await client.query(`SELECT user_id FROM workspace_members WHERE workspace_id=$1 AND role='owner' LIMIT 1`, [wsId]);
      userId = owner.rows[0]?.user_id;
    } else {
      created = true;
      const existing = await client.query('SELECT id, status FROM users WHERE lower(email)=$1', [ident.value]);
      if (existing.rowCount) {
        if (existing.rows[0].status !== 'active') throw new Error('حساب المالك موجود لكنه غير نشط');
        userId = existing.rows[0].id;
      } else {
        const u = await client.query(
          'INSERT INTO users(email, password_hash) VALUES ($1,$2) RETURNING id',
          [ident.value, auth.hashPassword(password)]
        );
        userId = u.rows[0].id;
      }
      const w = await client.query('INSERT INTO workspaces(name, settings, lang) VALUES ($1,$2::jsonb,$3) RETURNING id',
        [shopName, JSON.stringify(settings), lang]);
      wsId = w.rows[0].id;
      await client.query(`INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ($1,$2,'owner')`, [wsId, userId]);
      await client.query('INSERT INTO public_links(workspace_id, public_key) VALUES ($1,$2)', [wsId, publicKey()]);
      await client.query('INSERT INTO subscriptions(workspace_id) VALUES ($1)', [wsId]);
    }

    // العملاء
    phones = new Map();
    for (const o of legacyOrders) {
      const pn = auth.normalizePhone(o.phone);
      if (pn && !phones.has(pn)) phones.set(pn, String(o.customer || ''));
    }
    for (const [pn, name] of phones) {
      await client.query(
        `INSERT INTO customers(workspace_id, phone_norm, name) VALUES ($1,$2,$3)
         ON CONFLICT (workspace_id, phone_norm) DO UPDATE SET name=EXCLUDED.name, updated_at=now()`,
        [wsId, pn, name.slice(0, 80)]
      );
    }
    const custRows = await client.query('SELECT id, phone_norm FROM customers WHERE workspace_id=$1', [wsId]);
    const custByPhone = new Map(custRows.rows.map(r => [r.phone_norm, r.id]));

    // الطلبات: نفس المعرّفات ونفس confirmToken مع حفظ raw_json الأصلي
    const ids = [];
    const seen = new Set();
    for (const o of legacyOrders) {
      const id = String(o.id || '').slice(0, 80);
      const token = String(o.confirmToken || '').toLowerCase();
      if (!id || seen.has(id) || !/^[a-f0-9]{24,64}$/.test(token)) continue;
      seen.add(id);
      ids.push(id);
      const copy = { ...o, confirmToken: token, customerId: custByPhone.get(auth.normalizePhone(o.phone)) || null };
      const params = ord.orderToParams(wsId, copy, token);
      const r = await client.query(ord.UPSERT_SQL, params);
      if (r.rowCount) {
        await client.query('UPDATE orders SET confirm_token=$3 WHERE workspace_id=$1 AND id=$2 AND confirm_token<> $3',
          [wsId, id, token]);
      }
      const ev = await client.query(
        `SELECT 1 FROM order_events WHERE workspace_id=$1 AND order_id=$2 AND event_type='legacy_import' LIMIT 1`,
        [wsId, id]
      );
      if (!ev.rowCount) {
        await client.query(
          `INSERT INTO order_events(workspace_id, order_id, actor, event_type, payload)
           VALUES ($1,$2,'migration','legacy_import',$3)`,
          [wsId, id, JSON.stringify({ code: o.code, sourceSha: sourceSha.slice(0, 16), status: o.status })]
        );
      }
    }
    if (ids.length) {
      await client.query('DELETE FROM orders WHERE workspace_id=$1 AND NOT (id = ANY($2::text[]))', [wsId, ids]);
    }

    // كتالوج المنتجات المستخرج من الطلبات القديمة (قابل لإعادة التشغيل)
    await client.query(`DELETE FROM products WHERE workspace_id=$1 AND raw_json->>'migrated'='true'`, [wsId]);
    prodMap = new Map();
    for (const o of legacyOrders) {
      const name = String(o.product || '').trim();
      if (name && !prodMap.has(name)) prodMap.set(name, Number(o.unitPrice) || 0);
    }
    for (const [name, price] of prodMap) {
      await client.query(
        `INSERT INTO products(workspace_id, name, price, raw_json) VALUES ($1,$2,$3,$4)`,
        [wsId, name.slice(0, 200), price, JSON.stringify({ migrated: true, from: 'legacy-orders' })]
      );
    }

    await client.query(
      `INSERT INTO audit_logs(workspace_id, user_id, action, meta)
       VALUES ($1,$2,'migration.legacy_completed',$3)`,
      [wsId, userId, JSON.stringify({
        source_sha: sourceSha, source_file: path.basename(input), orders: info.orders,
        customers: phones.size, products: prodMap.size, demo: info.demo, rerun: !created
      })]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }

  // مقارنة قبل/بعد من قاعدة البيانات فعلياً
  const check = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    options: poolOptions()
  });
  try {
    const [ords, links, prods, custs] = await Promise.all([
      check.query('SELECT id, code, confirm_token, customer, phone, status, qty, unit_price, raw_json FROM orders WHERE workspace_id=$1', [wsId]),
      check.query('SELECT public_key FROM public_links WHERE workspace_id=$1 AND active=true', [wsId]),
      check.query('SELECT COUNT(*)::int AS n FROM products WHERE workspace_id=$1', [wsId]),
      check.query('SELECT COUNT(*)::int AS n FROM customers WHERE workspace_id=$1', [wsId])
    ]);
    const got = ords.rows;
    const expected = new Map(legacyOrders.map(o => [String(o.id), o]));
    const mismatches = [];
    if (got.length !== legacyOrders.length) mismatches.push(`عدد الطلبات ${got.length} ≠ ${legacyOrders.length}`);
    for (const r of got) {
      const o = expected.get(r.id);
      if (!o) { mismatches.push('معرّف غير متوقع: ' + r.id); continue; }
      if (r.code !== String(o.code)) mismatches.push('code مختلف: ' + r.id);
      if (r.confirm_token !== String(o.confirmToken).toLowerCase()) mismatches.push('confirmToken مختلف: ' + r.id);
      if (r.customer !== String(o.customer || '')) mismatches.push('customer مختلف: ' + r.id);
      if (r.phone !== String(o.phone || '')) mismatches.push('phone مختلف: ' + r.id);
      if (r.status !== String(o.status || '')) mismatches.push('status مختلف: ' + r.id);
      if (Number(r.qty) !== (Number(o.qty) || 1)) mismatches.push('qty مختلف: ' + r.id);
      if (Number(r.unit_price) !== (Number(o.unitPrice) || 0)) mismatches.push('unitPrice مختلف: ' + r.id);
      if (JSON.stringify(r.raw_json?.confirmToken || '').toLowerCase() !== JSON.stringify(String(o.confirmToken)).toLowerCase())
        mismatches.push('raw_json.confirmToken مختلف: ' + r.id);
    }
    console.log('\n=== مقارنة قبل/بعد الترحيل ===');
    console.log('  الطلبات:', legacyOrders.length, '→', got.length,
      '| معرّفات مطابقة:', got.every(r => expected.has(r.id)),
      '| رموز تأكيد مطابقة:', got.every(r => expected.get(r.id) && expected.get(r.id).confirmToken.toLowerCase() === r.confirm_token));
    console.log('  العملاء:', phones.size, '→', custs.rows[0].n, '| المنتجات:', prodMap.size, '→', prods.rows[0].n,
      '| رابط /o/ نشط:', links.rows.length);
    console.log('  ملف store.json القديم محفوظ ولم يُحذف:', fs.existsSync(input));
    if (mismatches.length) {
      console.error('  فروقات:', mismatches.slice(0, 10));
      process.exitCode = 1;
    } else {
      console.log('  ✓ الترحيل مطابق 1:1 (معرّفات الطلبات ورموز التأكيد والمعلومات الأساسية)');
    }
    return { apply: true, info, wsId, publicKey: links.rows[0]?.public_key, mismatches };
  } finally {
    await check.end();
  }
}

if (require.main === module) {
  run().catch(e => { console.error('فشل الترحيل:', e.message); process.exit(1); });
}
module.exports = { run, cleanSettings };
