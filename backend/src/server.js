import http from 'http';
import { Server } from 'socket.io';
import app from "./app.js";
import { startExpirySubscriber } from "./services/redisExpirySubscriber.js";
import { deleteAllExpiredPosts } from "./services/postService.js";

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: { origin: '*' }
});

// Middleware to authenticate WebSocket connections using your existing JWTs
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  // Verify JWT here. If valid, attach userId and apartmentId to the socket
  // next();
});

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.userId}`);

  // Join the specific community room
  const roomName = `apartment_${socket.apartmentId}`;
  socket.join(roomName);

  // Listen for new messages from this user
  socket.on('sendMessage', async (content) => {
    // Insert message into PostgreSQL using sql config
    // const newMessage = await sql`INSERT INTO messages... RETURNING *`

    // Broadcast instantly ONLY to users in the same apartment room
    io.to(roomName).emit('receiveMessage', newMessage[0]);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected');
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

startExpirySubscriber().catch((err) =>
  console.error('Failed to start Redis expiry subscriber:', err)
);

deleteAllExpiredPosts();