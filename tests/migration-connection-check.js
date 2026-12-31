const assert = require('node:assert/strict');
const { migrationConnectionString } = require('../db/migration-connection');

assert.equal(migrationConnectionString({ MIGRATION_DATABASE_URL: 'postgres://owner/db', DATABASE_URL: 'postgres://app/db' }), 'postgres://owner/db');
assert.equal(migrationConnectionString({ DATABASE_URL: 'postgres://app/db' }), 'postgres://app/db');
assert.equal(migrationConnectionString({}), '');
console.log('PASS migrations prefer the owner URL without changing the app runtime connection');
