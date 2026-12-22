const Redis = require('ioredis');

let redisClient = null;
let warningLogged = false;

function getRedisUrl() {
  return process.env.REDIS_URL || 'redis://localhost:6379';
}

function logRedisWarning(message) {
  if (!warningLogged) {
    warningLogged = true;
    console.warn(`[Redis] Unavailable (${message}). Falling back to PostgreSQL.`);
  }
}

/**
 * Returns a shared ioredis client for caching.
 * Uses lazyConnect + capped retries so missing Redis never crashes the API.
 */
function getRedisClient() {
  if (process.env.NODE_ENV === 'test' || process.env.REDIS_ENABLED === 'false') {
    return null;
  }

  if (!redisClient) {
    redisClient = new Redis(getRedisUrl(), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      retryStrategy(times) {
        if (times > 3) {
          return null; // Stop retrying after 3 attempts
        }
        return Math.min(times * 500, 1500);
      },
    });

    redisClient.on('ready', () => {
      warningLogged = false;
      console.log('[Redis] Connected successfully.');
    });

    redisClient.on('error', (err) => {
      logRedisWarning(err.message || 'connection error');
    });

    // Trigger initial connection without crashing if Redis is down
    redisClient.connect().catch((err) => {
      logRedisWarning(err.message || 'unable to connect');
    });
  }

  return redisClient;
}

async function closeRedisClient() {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
  }
}

module.exports = {
  getRedisClient,
  closeRedisClient,
  getRedisUrl,
};
