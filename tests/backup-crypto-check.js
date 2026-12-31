const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { keyFromEnv, seal, open } = require('../server/scripts/backup-crypto');

const key = crypto.randomBytes(32);
const dump = { format: 'hars-al-talabat-pg-logical-v1', createdAt: new Date().toISOString(), tables: { customers: [{ phone: '0550000000', name: 'private fixture' }] } };
const envelope = seal(dump, key);
assert.equal(envelope.algorithm, 'aes-256-gcm');
assert.equal(JSON.stringify(envelope).includes('0550000000'), false);
assert.deepEqual(open(envelope, key.toString('hex')), dump);
assert.throws(() => open(envelope, crypto.randomBytes(32).toString('hex')));
const altered = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -4) + 'AAAA' };
assert.throws(() => open(altered, key.toString('hex')));
assert.throws(() => keyFromEnv('bad'));
console.log('PASS encrypted backup envelope, wrong-key rejection, tamper detection and key validation');
