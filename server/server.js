const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const pool = require('./config/db');
const { getRedisClient, closeRedisClient } = require('./config/redis');
const runMigrations = require('./database/migrate');

const PORT = Number(process.env.PORT) || 5001;

async function startServer() {
  if (!process.env.JWT_SECRET) {
    console.error('Error: JWT_SECRET environment variable is required.');
    process.exit(1);
  }

  try {
    await pool.query('SELECT 1');
    await runMigrations();
    console.log('Connected to PostgreSQL and ensured migrations are up to date.');

    // Warm up Redis lazily; if unavailable, the app falls back to PostgreSQL cleanly
    getRedisClient();

    const server = app.listen(PORT, () => {
      console.log(`Sweety API server running at http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      console.log('Shutting down Sweety API server...');
      server.close(async () => {
        await closeRedisClient();
        await pool.end();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
