import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const TEST_PORT = 5439;
const TEST_DB_NAME = "khelpalat_test";
const TEST_DB_URL = `postgresql://postgres:postgres@127.0.0.1:${TEST_PORT}/${TEST_DB_NAME}?schema=public`;
const DATA_DIR = path.resolve(__dirname, "../.pgdata-test");

let pg: EmbeddedPostgres | null = null;

export async function setup(): Promise<void> {
  process.env.NODE_ENV = "test";
  process.env.PORT = "4001";
  process.env.JWT_SECRET = "khelpalat-test-secret-minimum-32-chars";
  process.env.JWT_EXPIRES_IN = "1d";
  process.env.FRONTEND_ORIGIN = "http://localhost:5173";
  process.env.DATABASE_URL = TEST_DB_URL;

  fs.rmSync(DATA_DIR, { recursive: true, force: true });

  pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: "postgres",
    password: "postgres",
    port: TEST_PORT,
    persistent: true,
  });

  await pg.initialise();
  await pg.start();
  await pg.createDatabase(TEST_DB_NAME);

  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "inherit",
  });
}

export async function teardown(): Promise<void> {
  if (pg) {
    const pgInternal = pg as unknown as {
      process?: { kill?: (signal?: NodeJS.Signals) => boolean };
    };
    try {
      await Promise.race([
        pg.stop(),
        new Promise<void>((resolve) =>
          setTimeout(() => {
            try {
              pgInternal.process?.kill?.("SIGKILL");
            } catch {
              // ignore
            }
            resolve();
          }, 3000)
        ),
      ]);
    } catch {
      try {
        pgInternal.process?.kill?.("SIGKILL");
      } catch {
        // ignore
      }
    }
    pg = null;
  }

  try {
    fs.rmSync(DATA_DIR, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 250,
    });
  } catch {
    // ignore Windows file-lock leftovers
  }
}
