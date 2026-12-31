const assert = require('node:assert/strict');
const { postgresSslOptions } = require('../db/postgres-ssl');

const url = host => `postgres://user:pass@${host}:5432/db`;

assert.deepEqual(postgresSslOptions({ connectionString: url('db.internal'), isRender: true }), {
  rejectUnauthorized: false, servername: 'db.internal'
});
assert.deepEqual(postgresSslOptions({ connectionString: url('dpg-example.render.com'), isRender: true }), {
  rejectUnauthorized: true, servername: 'dpg-example.render.com'
});
assert.equal(postgresSslOptions({ connectionString: url('db.internal'), isRender: true, sslMode: 'disable' }), false);
assert.equal(postgresSslOptions({ connectionString: url('dpg-example.render.com'), isRender: true, sslMode: 'require' }).rejectUnauthorized, false);
assert.equal(postgresSslOptions({ connectionString: url('db.local') }).rejectUnauthorized, true);
console.log('PASS PostgreSQL TLS modes for local, Render private, and Render public connections');
