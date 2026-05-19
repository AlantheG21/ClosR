import http from 'http';
import jwt from "jsonwebtoken";
import sql from "./config/db.js";
import app from "./app.js";
import { initIo } from "./config/socket.js";
import { startExpirySubscriber } from "./services/redisExpirySubscriber.js";
import { deleteAllExpiredPosts } from "./services/postService.js";

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// Initialize Socket.IO (also registers it in socket.js so getIo() works everywhere)
const io = initIo(server);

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

  // FETCH AND SEND CHAT HISTORY INSTANTLY (includes persisted reactions)
  try {
    const history = await sql`
      SELECT
        m.id::text,
        m.content,
        m.user_id::text AS "userId",
        u.display_name  AS "displayName",
        m.created_at    AS "createdAt",
        COALESCE(rx.reactions, '{}'::jsonb) AS reactions
      FROM messages m
      JOIN users u ON m.user_id = u.id
      LEFT JOIN LATERAL (
        SELECT jsonb_object_agg(sub.emoji, sub.user_ids) AS reactions
        FROM (
          SELECT emoji, jsonb_agg(user_id::text) AS user_ids
          FROM message_reactions
          WHERE message_id = m.id
          GROUP BY emoji
        ) sub
      ) rx ON true
      WHERE m.apartment_id = ${socket.apartmentId}
      ORDER BY m.created_at DESC
      LIMIT 50
    `;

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

      // Send to everyone in the room INCLUDING the sender (so sender gets real DB id)
      io.to(roomName).emit('receiveMessage', broadcastData);
    } catch (error) {
      console.error('Failed to save message to Supabase:', error);
    }
  });

  // HANDLE EMOJI REACTIONS ON CHAT MESSAGES (persisted, 1 per user per message)
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  socket.on('reactToMessage', async ({ messageId, emoji }) => {
    if (!messageId || !emoji || !UUID_RE.test(messageId)) return;
    try {
      const [existing] = await sql`
        SELECT emoji FROM message_reactions
        WHERE user_id = ${socket.userId} AND message_id = ${messageId}
      `;

      if (existing) {
        if (existing.emoji === emoji) {
          // Same emoji — toggle off
          await sql`DELETE FROM message_reactions WHERE user_id = ${socket.userId} AND message_id = ${messageId}`;
        } else {
          // Different emoji — replace
          await sql`UPDATE message_reactions SET emoji = ${emoji} WHERE user_id = ${socket.userId} AND message_id = ${messageId}`;
        }
      } else {
        await sql`INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (${messageId}, ${socket.userId}, ${emoji})`;
      }

      // Broadcast the full updated reactions for this message to the whole room
      const rows = await sql`
        SELECT emoji, jsonb_agg(user_id::text) AS user_ids
        FROM message_reactions WHERE message_id = ${messageId}
        GROUP BY emoji
      `;
      const reactions = Object.fromEntries(rows.map(r => [r.emoji, r.user_ids]));
      io.to(roomName).emit('messageReaction', { messageId, reactions });
    } catch (error) {
      console.error('Failed to save message reaction:', error);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.userId}`);
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});


startExpirySubscriber().catch((err) =>
  console.error('Failed to start Redis expiry subscriber:', err)
);

deleteAllExpiredPosts();
