require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('./seed');

async function main() {
  await connectDB();
  await seedDatabase({ force: process.argv.includes('--force') });
  await disconnectDB();
  process.exit(0);
}

main().catch((err) => {
  console.error('[Seed Failed]', err);
  process.exit(1);
});
