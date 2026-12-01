import EmbeddedPostgres from 'embedded-postgres';
import { execSync } from 'child_process';
import path from 'path';

const dataDir = path.resolve(__dirname, '../.pgdata');

async function main() {
  const command = process.argv.slice(2).join(' ');
  if (!command) {
    console.error('Usage: tsx scripts/with-db.ts "<command>"');
    process.exit(1);
  }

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
    // Already exists
  }

  try {
    execSync(command, {
      stdio: 'inherit',
      env: {
        ...process.env,
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/khelpalat?schema=public',
      },
    });
  } finally {
    await pg.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
