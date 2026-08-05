const { Client } = require('pg');
const { databaseConfig, loadEnv } = require('./lib/env');

loadEnv('.env');

function classifyDatabaseError(error) {
  const message = String(error.message || '').toLowerCase();
  const code = String(error.code || '').toUpperCase();

  if (!error) return 'Erreur inconnue';

  if (code === '28P01') return 'Mot de passe incorrect';
  if (code === '3D000') return 'Base de donnees inexistante';
  if (code === 'ECONNREFUSED') return 'Acces reseau refuse';
  if (code === 'ENOTFOUND') return 'Hote introuvable';
  if (code === 'ETIMEDOUT' || message.includes('timeout') || message.includes('timed out')) return 'Timeout de connexion';
  if (message.includes('certificate') || message.includes('ssl') || message.includes('self signed')) return 'Probleme SSL';
  return `Autre erreur: ${error.message || 'Erreur de connexion inconnue'}`;
}

async function main() {
  const config = databaseConfig();
  if (!config.connectionString) {
    console.error('Connexion PostgreSQL impossible : DATABASE_URL manquante');
    process.exit(1);
  }

  const client = new Client(config);
  const start = Date.now();

  try {
    await client.connect();
    const result = await client.query('SELECT NOW() AS server_time');
    const serverTime = result.rows?.[0]?.server_time;
    const duration = Date.now() - start;
    console.log('Connexion PostgreSQL reussie.');
    console.log(`Heure serveur: ${serverTime}`);
    console.log(`Latence: ${duration}ms`);
  } catch (error) {
    const reason = classifyDatabaseError(error);
    console.error(`Connexion PostgreSQL impossible : ${reason}`);
    process.exit(1);
  } finally {
    try {
      await client.end();
    } catch {}
  }
}

main();
