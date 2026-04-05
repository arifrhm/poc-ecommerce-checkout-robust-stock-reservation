import { createClient } from 'redis';

// Create Redis client
const client = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
  },
  password: process.env.REDIS_PASSWORD || undefined,
});

// Handle connection errors
client.on('error', (err) => {
  console.error('Redis Client Error:', err);
});

client.on('connect', () => {
  console.log('Redis Client Connected');
});

client.on('disconnect', () => {
  console.log('Redis Client Disconnected');
});

// Connect to Redis
export const connectRedis = async () => {
  try {
    await client.connect();
    console.log('Redis connected successfully');
    return true;
  } catch (error) {
    console.error('Redis connection failed:', error.message);
    throw error;
  }
};

// Disconnect from Redis
export const disconnectRedis = async () => {
  try {
    await client.disconnect();
    console.log('Redis disconnected successfully');
  } catch (error) {
    console.error('Redis disconnect error:', error.message);
  }
};

// Set a key with TTL
export const setWithTTL = async (key, value, ttlSeconds) => {
  try {
    const serialized = typeof value === 'object' ? JSON.stringify(value) : value;
    await client.setEx(key, ttlSeconds, serialized);
    return true;
  } catch (error) {
    console.error('Redis set error:', error.message);
    throw error;
  }
};

// SETNX: Set key if Not eXists - Atomic operation
// Returns true if key was set (didn't exist), false if key already exists
export const setNX = async (key, value, ttlSeconds = null) => {
  try {
    const serialized = typeof value === 'object' ? JSON.stringify(value) : value;

    // Use set with NX option (only set if key doesn't exist)
    const result = await client.set(key, serialized, {
      NX: true, // Only set if key doesn't exist
      EX: ttlSeconds, // Set expiration time in seconds
    });

    // result is 'OK' if key was set, null if key already existed
    return result === 'OK';
  } catch (error) {
    console.error('Redis SETNX error:', error.message);
    throw error;
  }
};

// Get a key
export const get = async (key) => {
  try {
    const value = await client.get(key);
    if (!value) return null;

    // Try to parse as JSON
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  } catch (error) {
    console.error('Redis get error:', error.message);
    throw error;
  }
};

// Delete a key
export const del = async (key) => {
  try {
    await client.del(key);
    return true;
  } catch (error) {
    console.error('Redis delete error:', error.message);
    throw error;
  }
};

// Set multiple values in a hash
export const hSet = async (key, field, value) => {
  try {
    const serialized = typeof value === 'object' ? JSON.stringify(value) : value;
    await client.hSet(key, field, serialized);
    return true;
  } catch (error) {
    console.error('Redis hSet error:', error.message);
    throw error;
  }
};

// Get a value from a hash
export const hGet = async (key, field) => {
  try {
    const value = await client.hGet(key, field);
    if (!value) return null;

    // Try to parse as JSON
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  } catch (error) {
    console.error('Redis hGet error:', error.message);
    throw error;
  }
};

// Get all values from a hash
export const hGetAll = async (key) => {
  try {
    const hash = await client.hGetAll(key);
    const result = {};

    for (const [field, value] of Object.entries(hash)) {
      try {
        result[field] = JSON.parse(value);
      } catch {
        result[field] = value;
      }
    }

    return result;
  } catch (error) {
    console.error('Redis hGetAll error:', error.message);
    throw error;
  }
};

// Delete a field from a hash
export const hDel = async (key, field) => {
  try {
    await client.hDel(key, field);
    return true;
  } catch (error) {
    console.error('Redis hDel error:', error.message);
    throw error;
  }
};

// Check if a key exists
export const exists = async (key) => {
  try {
    const result = await client.exists(key);
    return result === 1;
  } catch (error) {
    console.error('Redis exists error:', error.message);
    throw error;
  }
};

// Set TTL on an existing key
export const expire = async (key, ttlSeconds) => {
  try {
    await client.expire(key, ttlSeconds);
    return true;
  } catch (error) {
    console.error('Redis expire error:', error.message);
    throw error;
  }
};

// Get remaining TTL
export const ttl = async (key) => {
  try {
    return await client.ttl(key);
  } catch (error) {
    console.error('Redis ttl error:', error.message);
    throw error;
  }
};

// Increment a counter
export const incr = async (key) => {
  try {
    return await client.incr(key);
  } catch (error) {
    console.error('Redis incr error:', error.message);
    throw error;
  }
};

// Add to sorted set (useful for queues/scheduling)
export const zAdd = async (key, score, member) => {
  try {
    const serialized = typeof member === 'object' ? JSON.stringify(member) : member;
    await client.zAdd(key, { score, value: serialized });
    return true;
  } catch (error) {
    console.error('Redis zAdd error:', error.message);
    throw error;
  }
};

// Get range from sorted set by score
export const zRangeByScore = async (key, min, max) => {
  try {
    const members = await client.zRangeByScore(key, min, max);
    return members.map((member) => {
      try {
        return JSON.parse(member);
      } catch {
        return member;
      }
    });
  } catch (error) {
    console.error('Redis zRangeByScore error:', error.message);
    throw error;
  }
};

// Remove from sorted set
export const zRem = async (key, member) => {
  try {
    const serialized = typeof member === 'object' ? JSON.stringify(member) : member;
    await client.zRem(key, serialized);
    return true;
  } catch (error) {
    console.error('Redis zRem error:', error.message);
    throw error;
  }
};

export default client;
