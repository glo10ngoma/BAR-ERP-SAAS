const fs = require('fs');
const path = require('path');

function loadEnv(file = '.env') {
  const envPath = path.resolve(process.cwd(), file);
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    value = value.replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

function databaseConfig() {
  const connectionString = (process.env.DATABASE_URL || '').replace(/^[ '"]+|[ '"]+$/g, '');
  return {
    connectionString,
    ssl: process.env.DATABASE_SSL === 'true' || connectionString.includes('supabase.co') ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: Number(process.env.PG_CONNECTION_TIMEOUT_MS || 15000),
    query_timeout: Number(process.env.PG_QUERY_TIMEOUT_MS || 60000),
    statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS || 60000),
  };
}

module.exports = { loadEnv, databaseConfig };
