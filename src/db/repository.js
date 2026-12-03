const path = require('node:path');
const { createSqliteStore } = require('./sqliteStore');
const { createSupabaseStore } = require('./supabaseStore');

function createRepository({
  dbPath = path.join(__dirname, '..', '..', 'data', 'jewellery.db'),
  uploadsDir = path.join(__dirname, '..', '..', 'uploads'),
  fetchFn = globalThis.fetch,
} = {}) {
  const modePref = (process.env.DB_MODE || 'auto').toLowerCase();
  const hasSupabase =
    Boolean(process.env.SUPABASE_URL) && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (modePref !== 'sqlite' && hasSupabase) {
    return createSupabaseStore({
      supabaseUrl: process.env.SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      anonKey: process.env.SUPABASE_ANON_KEY,
      storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'jewellery-images',
      fetchFn,
    });
  }

  return createSqliteStore({ dbPath, uploadsDir });
}

module.exports = {
  createRepository,
};
