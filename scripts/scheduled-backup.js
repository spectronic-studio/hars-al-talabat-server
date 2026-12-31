#!/usr/bin/env node
/* نقطة تشغيل للـ cron/Render Job: تُنشئ نسخة يومية مشفرة، ولا تحذف أو تستبدل النسخ السابقة. */
const path = require('path');
const { spawnSync } = require('child_process');

const dir = path.resolve(process.env.HARES_BACKUP_DIR || path.join(__dirname, '..', '..', 'backups'));
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const out = path.join(dir, `hares-${stamp}.json.enc`);
const child = spawnSync(process.execPath, [path.join(__dirname, 'backup.js'), out], {
  cwd: path.resolve(__dirname, '..'), env: process.env, stdio: 'inherit', windowsHide: true
});
if (child.error) { console.error('تعذر تشغيل النسخ الاحتياطي:', child.error.message); process.exit(1); }
process.exit(child.status == null ? 1 : child.status);
