const crypto = require('crypto');

const ENCRYPTED_FORMAT = 'hares-al-talabat-pg-logical-encrypted-v1';
const PLAIN_FORMAT = 'hars-al-talabat-pg-logical-v1';
const AAD = Buffer.from(ENCRYPTED_FORMAT, 'utf8');

function keyFromEnv(value = process.env.HARES_BACKUP_KEY) {
  const key = String(value || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error('HARES_BACKUP_KEY must be 32 bytes encoded as 64 hexadecimal characters');
  return Buffer.from(key, 'hex');
}

function seal(dump, key = keyFromEnv()) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(AAD);
  const plaintext = Buffer.from(JSON.stringify(dump), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    format: ENCRYPTED_FORMAT,
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64')
  };
}

function open(envelope, key = process.env.HARES_BACKUP_KEY) {
  if (envelope?.format === PLAIN_FORMAT) {
    console.warn('تحذير: هذه نسخة قديمة غير مشفرة. احفظها في موقع محدود الصلاحيات وأعد نسخها بصيغة مشفرة.');
    return envelope;
  }
  if (envelope?.format !== ENCRYPTED_FORMAT || envelope.algorithm !== 'aes-256-gcm') throw new Error('صيغة نسخة غير معروفة');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFromEnv(key), Buffer.from(envelope.iv, 'base64'));
  decipher.setAAD(AAD);
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64')), decipher.final()]);
  const dump = JSON.parse(plaintext.toString('utf8'));
  if (dump?.format !== PLAIN_FORMAT) throw new Error('محتوى النسخة غير صالح: إصدار البيانات الداخلي غير معروف');
  if (!dump.tables || typeof dump.tables !== 'object' || Array.isArray(dump.tables)) throw new Error('محتوى النسخة غير صالح: جدول البيانات مفقود');
  return dump;
}

module.exports = { ENCRYPTED_FORMAT, PLAIN_FORMAT, keyFromEnv, seal, open };
