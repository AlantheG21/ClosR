const { createClient } = require('redis');

const client = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  },
});

client.on('error', (err) => console.error('Redis error:', err));

// Connect once when the module is first loaded
client.connect().catch((err) => console.error('Redis connect failed:', err));

module.exports = client;
