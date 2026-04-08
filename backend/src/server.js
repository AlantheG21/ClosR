import { createServer } from 'http';
import jwt from 'jsonwebtoken';
import app from './app.js';
import sql from './config/db.js';
import { initIo } from './config/socket.js';
import { startExpirySubscriber } from './services/redisExpirySubscriber.js';
import { deleteAllExpiredPosts } from './services/postService.js';

const PORT = process.env.PORT || 5000;

const httpServer = createServer(app);
const io = initIo(httpServer);

io.on('connection', (socket) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) { socket.disconnect(true); return; }

  let decoded;
  try { decoded = jwt.verify(token, process.env.JWT_SECRET); }
  catch { socket.disconnect(true); return; }

  sql`SELECT apartment_id FROM users WHERE id = ${decoded.userId}`
    .then(([user]) => {
      if (!user?.apartment_id) { socket.disconnect(true); return; }
      socket.join(user.apartment_id);
    })
    .catch(() => socket.disconnect(true));
});

httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`));

startExpirySubscriber().catch((err) =>
  console.error('Failed to start Redis expiry subscriber:', err)
);

deleteAllExpiredPosts();
