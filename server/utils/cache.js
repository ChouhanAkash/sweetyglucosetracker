const { getRedisClient } = require('../config/redis');

const REPORT_CACHE_TTL_SECONDS = Number(process.env.REPORT_CACHE_TTL_SECONDS) || 300; // 5 minutes

function buildReportCacheKey(userId, reportType, date) {
  return `sweety:report:user:${userId}:${reportType}:${date}`;
}

function getClient(overrideClient) {
  if (overrideClient !== undefined) return overrideClient;
  return getRedisClient();
}

async function getCachedJson(key, overrideClient) {
  const client = getClient(overrideClient);
  if (!client || client.status !== 'ready') {
    return null;
  }

  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn(`[Cache] Read failed for ${key}: ${err.message}`);
    return null;
  }
}

async function setCachedJson(
  key,
  value,
  ttlSeconds = REPORT_CACHE_TTL_SECONDS,
  overrideClient
) {
  const client = getClient(overrideClient);
  if (!client || client.status !== 'ready') {
    return false;
  }

  try {
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    return true;
  } catch (err) {
    console.warn(`[Cache] Write failed for ${key}: ${err.message}`);
    return false;
  }
}

/**
 * Deletes only the affected user's cached report entries using SCAN so
 * Redis is never blocked and other users' caches are untouched.
 */
async function invalidateUserReportCache(userId, overrideClient) {
  const client = getClient(overrideClient);
  if (!client || client.status !== 'ready') {
    return 0;
  }

  const pattern = `sweety:report:user:${userId}:*`;
  let cursor = '0';
  let deletedCount = 0;

  try {
    do {
      const [nextCursor, keys] = await client.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        deletedCount += await client.del(...keys);
      }
    } while (cursor !== '0');
    return deletedCount;
  } catch (err) {
    console.warn(`[Cache] Invalidation failed for user ${userId}: ${err.message}`);
    return 0;
  }
}

module.exports = {
  buildReportCacheKey,
  getCachedJson,
  setCachedJson,
  invalidateUserReportCache,
};
