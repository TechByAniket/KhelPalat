import EmbeddedPostgres from 'embedded-postgres';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

let pgInstance: EmbeddedPostgres | null = null;

export async function setup() {
  const dataDir = path.resolve(__dirname, '../.pgdata-test');
  if (fs.existsSync(dataDir)) {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  pgInstance = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port: 5434,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });

  await pgInstance.initialise();
  await pgInstance.start();
  await pgInstance.createDatabase('khelpalat_test');

  execSync('npx prisma db push --skip-generate', {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'pipe',
    env: {
      ...process.env,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5434/khelpalat_test?schema=public',
    },
  });
}

export async function teardown() {
  if (pgInstance) {
    await pgInstance.stop();
    pgInstance = null;
  }
}
