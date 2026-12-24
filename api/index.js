const mongoApp = require('../backend/src/app');
const { connectDB, getDBMode } = require('../backend/src/config/db');
const { seedDatabase } = require('../backend/src/utils/seed');
const { createServerlessDemoApp } = require('../backend/src/utils/serverlessDemoApp');

let initPromise = null;
let demoApp = null;

function getDemoApp() {
  if (!demoApp) {
    demoApp = createServerlessDemoApp();
  }
  return demoApp;
}

async function ensureMongoConnected() {
  if (getDBMode() !== 'unconnected') return;
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      await seedDatabase({ force: false });
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  // Use real MongoDB + Mongoose whenever MONGODB_URI is configured
  if (process.env.MONGODB_URI) {
    try {
      await ensureMongoConnected();
      return mongoApp(req, res);
    } catch (err) {
      return res.status(500).json({
        message: err.message || 'MongoDB connection failed.',
      });
    }
  }

  // Otherwise serve the instant serverless demo API so the deployed URL works immediately
  return getDemoApp()(req, res);
};
