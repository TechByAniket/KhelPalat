import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  try {
    const res = await prisma.$queryRawUnsafe('SELECT current_database() as db, version() as ver');
    console.log('Connected to PostgreSQL:', res);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Connection failed:', err.message);
  process.exit(1);
});
