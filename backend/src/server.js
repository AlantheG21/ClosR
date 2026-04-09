import http from 'http';
import { Server } from 'socket.io';
import jwt from "jsonwebtoken";
import sql from "./config/db.js";
import app from "./app.js";
import { startExpirySubscriber } from "./services/redisExpirySubscriber.js";
import { deleteAllExpiredPosts } from "./services/postService.js";

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: { origin: '*' }
});

// Middleware to authenticate WebSocket connections and fetch apartment_id
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error("Authentication error: No token provided"));
    }

    // Decode the JWT to get the userId
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;

    // Fetch the user's apartment_id from Supabase
    const user = await sql`
      SELECT apartment_id
      FROM users
      WHERE id = ${socket.userId}
    `;

    if (!user.length) {
      return next(new Error("Authentication error: User not found"));
    }

    // Attach the apartmentId to the socket session
    socket.apartmentId = user[0].apartment_id;
    next();
  } catch (err) {
    console.error("Socket authentication failed:", err.message);
    next(new Error("Authentication error"));
  }
});

io.on('connection', async (socket) => {
  console.log(`User connected: ${socket.userId} to apartment_${socket.apartmentId}`);

  const roomName = `apartment_${socket.apartmentId}`;
  socket.join(roomName);

  // FETCH AND SEND CHAT HISTORY INSTANTLY
  try {
    const history = await sql`
      SELECT
        m.id::text,
        m.content,
        m.user_id::text AS "userId",
        u.display_name AS "displayName",
        m.created_at AS "createdAt"
      FROM messages m
      JOIN users u ON m.user_id = u.id
      WHERE m.apartment_id = ${socket.apartmentId}
      ORDER BY m.created_at DESC
      LIMIT 50
    `;

    // Emit the history only to the user who just connected
    socket.emit('chatHistory', history);
  } catch (error) {
    console.error('Failed to fetch chat history:', error);
  }

  // HANDLE NEW INCOMING MESSAGES
  socket.on('sendMessage', async (messageData) => {
    try {
      const savedMessage = await sql`
        INSERT INTO messages (apartment_id, user_id, content)
        VALUES (${socket.apartmentId}, ${socket.userId}, ${messageData.content})
        RETURNING id, content, created_at
      `;

      const broadcastData = {
        id: savedMessage[0].id.toString(),
        content: savedMessage[0].content,
        userId: socket.userId.toString(),
        displayName: messageData.displayName,
        createdAt: savedMessage[0].created_at
      };

      // This sends to everyone in the room EXCEPT the sender
      socket.to(roomName).emit('receiveMessage', broadcastData);
    } catch (error) {
      console.error('Failed to save message to Supabase:', error);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.userId}`);
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`));

startExpirySubscriber().catch((err) =>
  console.error('Failed to start Redis expiry subscriber:', err)
);

deleteAllExpiredPosts();
