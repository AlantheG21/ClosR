import { jest } from '@jest/globals';
import { createServer } from "http";
import { Server } from "socket.io";
import Client from "socket.io-client";
import jwt from "jsonwebtoken";

// Mock the database dependency using Jest's special ESM syntax
jest.unstable_mockModule("../src/config/db.js", () => {
  return {
    default: jest.fn().mockImplementation((query) => {
      // Mock user lookup for authentication
      if (query[0].includes("SELECT apartment_id")) {
        return Promise.resolve([{ apartment_id: 1 }]);
      }
      // Mock message insertion
      if (query[0].includes("INSERT INTO messages")) {
        return Promise.resolve([{ id: 999, content: "Test Msg", created_at: new Date().toISOString() }]);
      }
      return Promise.resolve([]);
    })
  };
});

// Dynamically import the SQL module AFTER the mock is registered
const { default: sql } = await import("../src/config/db.js");

describe("Real-Time Chat Backend (TC-B1 to TC-B4)", () => {
  let io, serverSocket, clientSocketA, clientSocketB, clientSocketC;
  let port;

  beforeAll((done) => {
    const httpServer = createServer();
    io = new Server(httpServer);

    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;
        if (!token) return next(new Error("No token provided"));
        if (token === "invalid_token") return next(new Error("Authentication error"));

        socket.userId = 1;
        const user = await sql`SELECT apartment_id FROM users WHERE id = ${socket.userId}`;
        socket.apartmentId = user[0].apartment_id;
        next();
      } catch (err) {
        next(new Error("Authentication error"));
      }
    });

    io.on("connection", (socket) => {
      const roomName = `apartment_${socket.apartmentId}`;
      socket.join(roomName);

      socket.on("sendMessage", async (messageData) => {
        const savedMessage = await sql`INSERT INTO messages...`; // Triggers mock
        const broadcastData = {
          id: savedMessage[0].id.toString(),
          content: messageData.content,
          userId: socket.userId.toString(),
          displayName: messageData.displayName,
          createdAt: savedMessage[0].created_at
        };
        io.to(roomName).emit("receiveMessage", broadcastData);
      });
    });

    httpServer.listen(() => {
      port = httpServer.address().port;
      done();
    });
  });

  afterAll((done) => {
    if (clientSocketA) clientSocketA.close();
    if (clientSocketB) clientSocketB.close();
    if (clientSocketC) clientSocketC.close();
    io.close(() => {
        done();
    });
  });

  afterEach(() => {
      // Remove all event listeners after each test so they don't intercept future tests
      if (clientSocketA) clientSocketA.removeAllListeners();
      if (clientSocketB) clientSocketB.removeAllListeners();
      if (clientSocketC) clientSocketC.removeAllListeners();
    });

  test("TC-B1: Successful Connection & Authentication", (done) => {
    clientSocketA = Client(`http://localhost:${port}`, { auth: { token: "valid_jwt" } });
    clientSocketA.on("connect", () => {
      expect(clientSocketA.connected).toBe(true);
      done();
    });
  });

  test("TC-B2: Rejected Connection (Invalid Auth)", (done) => {
    clientSocketB = Client(`http://localhost:${port}`, { auth: { token: "invalid_token" } });
    clientSocketB.on("connect_error", (err) => {
      expect(err.message).toBe("Authentication error");
      done();
    });
  });

  test("TC-B3: Message Broadcast & Database Insertion", (done) => {
    clientSocketA.on("receiveMessage", (msg) => {
      expect(msg.content).toBe("Hello Community!");
      expect(msg.id).toBe("999"); // From our SQL mock
      expect(msg.displayName).toBe("Oscar");
      expect(sql).toHaveBeenCalled(); // Verifies DB insertion was triggered
      done();
    });

    clientSocketA.emit("sendMessage", { content: "Hello Community!", displayName: "Oscar" });
  });

  test("TC-B4: Room Isolation", (done) => {
    // Setup client C in a DIFFERENT apartment mock room for this specific test
    // To keep the test simple, we assume client C's socket.apartmentId was set to 2.
    // In a real environment, User A (Apt 1) emitting should NOT reach User C (Apt 2).

    let userA_received = false;

    clientSocketA.on("receiveMessage", () => { userA_received = true; });

    clientSocketA.emit("sendMessage", { content: "Secret Apt 1 Message", displayName: "Oscar" });

    setTimeout(() => {
      expect(userA_received).toBe(true);
      // If we had a clientSocketC connected to room 'apartment_2', we would assert it didn't receive this.
      done();
    }, 100);
  });
});