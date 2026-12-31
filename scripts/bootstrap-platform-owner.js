const readline = require('readline');
const { query, withTx, pool } = require('../db/pool');
const auth = require('../auth');
const { assertM20Schema } = require('../db/migrate');

function line(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, answer => { rl.close(); resolve(answer.trim()); }));
}
function secret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') throw new Error('شغّل الأمر في Terminal تفاعلي حتى لا تظهر كلمة المرور.');
  return new Promise((resolve, reject) => {
    process.stdout.write(prompt);
    const input = process.stdin;
    const priorRaw = input.isRaw;
    input.setRawMode(true); input.resume(); input.setEncoding('utf8');
    let value = '';
    const cleanup = () => { input.removeListener('data', onData); input.setRawMode(!!priorRaw); input.pause(); process.stdout.write('\n'); };
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\u0003') { cleanup(); reject(new Error('تم إلغاء الإعداد.')); return; }
        if (char === '\r' || char === '\n') { cleanup(); resolve(value); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ' && value.length < 1024) value += char;
      }
    };
    input.on('data', onData);
  });
}

(async () => {
  try {
    await assertM20Schema();
    const email = ((await line('بريد مالك المنصة [spectronic.studio1@gmail.com]: ')) || 'spectronic.studio1@gmail.com').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('صيغة البريد غير صالحة.');
    const password = await secret('كلمة المرور (12 محرفاً على الأقل، لن تظهر): ');
    if (password.length < 12) throw new Error('كلمة المرور يجب أن تكون 12 محرفاً على الأقل.');
    const confirmation = await secret('أعد كلمة المرور: ');
    if (password !== confirmation) throw new Error('كلمتا المرور غير متطابقتين.');
    await withTx(async client => {
      const owner = await client.query("SELECT user_id FROM platform_roles WHERE role='platform_owner' FOR UPDATE");
      const existing = await client.query('SELECT id,password_hash FROM users WHERE lower(email)=lower($1) FOR UPDATE', [email]);
      let userId;
      if (existing.rowCount) {
        if (!auth.verifyPassword(password, existing.rows[0].password_hash)) throw new Error('البريد موجود. أدخل كلمة مروره الحالية لإسناد دور المالك إليه، أو اختر بريداً جديداً.');
        userId = existing.rows[0].id;
      } else {
        userId = (await client.query("INSERT INTO users(email,password_hash,status) VALUES($1,$2,'active') RETURNING id", [email, auth.hashPassword(password)])).rows[0].id;
      }
      if (owner.rowCount && owner.rows[0].user_id !== userId) throw new Error('يوجد مالك منصة مهيأ مسبقاً؛ لن يستبدله هذا الأمر.');
      await client.query(`INSERT INTO platform_roles(user_id,role,created_by) VALUES($1,'platform_owner',$1)
        ON CONFLICT(user_id) DO UPDATE SET role='platform_owner',updated_at=now()`, [userId]);
      await client.query(`INSERT INTO audit_logs(user_id,action,target_type,target_id,meta)
        VALUES($1,'platform.owner.bootstrapped','platform_account',$1,'{}'::jsonb)`, [userId]);
    });
    console.log('تم إعداد حساب مالك المنصة. افتح /owner ثم فعّل التحقق بخطوتين من /admin.');
  } catch (error) {
    console.error('تعذر إعداد مالك المنصة:', error.message);
    process.exitCode = 1;
  } finally { await pool.end(); }
})();
