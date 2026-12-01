import EmbeddedPostgres from 'embedded-postgres';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { prisma } from '../src/config/prisma';

let pgInstance: EmbeddedPostgres | null = null;
let initialized = false;

export async function startTestDb(): Promise<void> {
  if (initialized) return;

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
  });

  await pgInstance.initialise();
  await pgInstance.start();
  await pgInstance.createDatabase('khelpalat_test');

  execSync('npx prisma db push --skip-generate', {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'pipe',
    env: process.env,
  });

  initialized = true;
}

export async function stopTestDb(): Promise<void> {
  await prisma.$disconnect();
  if (pgInstance) {
    await pgInstance.stop();
    pgInstance = null;
  }
  initialized = false;
}
