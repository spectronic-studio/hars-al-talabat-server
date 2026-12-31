function migrationConnectionString(env = process.env) {
  return String(env.MIGRATION_DATABASE_URL || env.DATABASE_URL || '').trim();
}

module.exports = { migrationConnectionString };
