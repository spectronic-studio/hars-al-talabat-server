const assert = require('node:assert/strict');
const { clientIp } = require('../server/client-ip');
const { cookieValue } = require('../server/auth');

const req = { socket: { remoteAddress: '::ffff:127.0.0.1' }, headers: {
  'cf-connecting-ip': '203.0.113.10', 'x-real-ip': '203.0.113.11', 'x-forwarded-for': '192.0.2.99, 203.0.113.12'
} };
process.env.HARES_PROXY_IP_HEADER = 'socket';
assert.equal(clientIp(req), '127.0.0.1');
process.env.HARES_PROXY_IP_HEADER = 'x-forwarded-for';
assert.equal(clientIp(req), '203.0.113.12');
req.headers['x-forwarded-for'] = 'attacker-controlled, invalid';
assert.equal(clientIp(req), '127.0.0.1');
process.env.HARES_PROXY_IP_HEADER = 'cf-connecting-ip';
assert.equal(clientIp(req), '203.0.113.10');
process.env.HARES_PROXY_IP_HEADER = 'unknown';
assert.equal(clientIp(req), '127.0.0.1');
assert.equal(cookieValue({ headers: { cookie: 'og_session=%E0%A4%A' } }), '');
assert.equal(cookieValue({ headers: { cookie: 'other=x; og_session=abc%2Fdef' } }), 'abc/def');
console.log('PASS client IP source is explicit, IP-validated and spoof-resistant by default');
console.log('PASS malformed cookie encoding is safely ignored');
