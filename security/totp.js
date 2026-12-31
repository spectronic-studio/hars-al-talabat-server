const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD = 30;

function base32Encode(input) {
  const bytes = Buffer.from(input);
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(input) {
  const source = String(input || '').toUpperCase().replace(/=+$/,'');
  let bits = 0, value = 0; const out = [];
  for (const ch of source) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('invalid base32 secret');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function generateSecret() { return base32Encode(crypto.randomBytes(20)); }
function codeAt(secret, at = Date.now()) {
  const counter = Math.floor(at / 1000 / PERIOD);
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const offset = digest[digest.length - 1] & 15;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(value).padStart(6, '0');
}
function verify(secret, code, at = Date.now()) {
  const candidate = String(code || '').replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(candidate)) return false;
  const provided = Buffer.from(candidate);
  for (const offset of [-1, 0, 1]) {
    const expected = Buffer.from(codeAt(secret, at + offset * PERIOD * 1000));
    if (crypto.timingSafeEqual(provided, expected)) return true;
  }
  return false;
}
function encryptionKey() {
  const raw = String(process.env.HARES_CONNECTION_KEY || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw Object.assign(new Error('account security encryption is not configured'), { status: 503 });
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(raw, 'hex'), Buffer.alloc(0), Buffer.from('hares-account-totp-v1'), 32));
}
function seal(userId, secret) {
  const nonce = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), nonce);
  cipher.setAAD(Buffer.from(String(userId)));
  const ciphertext = Buffer.concat([cipher.update(String(secret), 'utf8'), cipher.final()]);
  return { ciphertext, nonce, authTag: cipher.getAuthTag() };
}
function open(userId, row, prefix = '') {
  const ciphertext = row[`${prefix}ciphertext`], nonce = row[`${prefix}nonce`], authTag = row[`${prefix}auth_tag`];
  if (!ciphertext || !nonce || !authTag) throw new Error('encrypted authenticator secret missing');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), nonce);
  decipher.setAAD(Buffer.from(String(userId))); decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
function recoveryCodes(count = 10) {
  return Array.from({ length: count }, () => crypto.randomBytes(12).toString('hex').toUpperCase());
}
function hashRecovery(code) {
  const normalized = String(code || '').replace(/[\s-]/g, '').toUpperCase();
  return /^[A-F0-9]{24}$/.test(normalized) ? crypto.createHash('sha256').update('hares-recovery-v1:').update(normalized).digest('hex') : '';
}

module.exports = { generateSecret, codeAt, verify, seal, open, recoveryCodes, hashRecovery, base32Encode, base32Decode, PERIOD };
