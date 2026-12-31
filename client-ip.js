const net = require('net');

const HEADERS = new Set(['x-forwarded-for','x-real-ip','cf-connecting-ip']);

function cleanIp(value) {
  const raw = String(value || '').trim();
  const ip = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  return net.isIP(ip) ? ip : '';
}

function clientIp(req) {
  const remote = cleanIp(req.socket?.remoteAddress) || 'unknown';
  const mode = String(process.env.HARES_PROXY_IP_HEADER || 'socket').trim().toLowerCase();
  if (!HEADERS.has(mode)) return remote;
  const raw = String(req.headers?.[mode] || '');
  const chosen = mode === 'x-forwarded-for' ? raw.split(',').at(-1) : raw;
  return cleanIp(chosen) || remote;
}

module.exports = { clientIp, cleanIp, HEADERS };
