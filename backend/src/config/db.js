const mongoose = require('mongoose');

let memoryServer = null;
let activeMode = 'unconnected';

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return { mode: activeMode, uri: process.env.MONGODB_URI || '' };
  }

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ecommerce_oms';
  const allowFallback =
    !process.env.VERCEL &&
    String(process.env.ENABLE_MEMORY_DB_FALLBACK || 'true').toLowerCase() === 'true';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2500,
    });
    activeMode = uri.includes('mongodb+srv') ? 'atlas' : 'local';
    console.log(`[DB] Connected to MongoDB (${activeMode}): ${mongoose.connection.name}`);
    return { mode: activeMode, uri };
  } catch (err) {
    if (!allowFallback) {
      throw err;
    }
    console.warn(`[DB] Could not reach ${uri}. Starting in-memory MongoDB server fallback...`);
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'ecommerce_oms',
      },
    });
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    activeMode = 'memory';
    console.log(`[DB] Connected to MongoDB (in-memory engine): ${mongoose.connection.name}`);
    return { mode: activeMode, uri: memUri };
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function getDBMode() {
  return activeMode;
}

module.exports = { connectDB, disconnectDB, getDBMode };
