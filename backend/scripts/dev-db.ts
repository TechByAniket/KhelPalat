import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';

const dataDir = path.resolve(__dirname, '../.pgdata');

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port: 5433,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });

  try {
    await pg.initialise();
  } catch {
    // Already initialized
  }

  await pg.start();
  try {
    await pg.createDatabase('khelpalat');
  } catch {
    // Database already exists
  }

  console.log('Embedded PostgreSQL running on postgresql://postgres:postgres@localhost:5433/khelpalat');

  const shutdown = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start embedded Postgres:', err);
  process.exit(1);
});
