const jwt = require('jsonwebtoken');
const CareCircle = require('../models/CareCircle');

// Dynamically compute all online user IDs in a Care Circle room and broadcast
const updatePresenceAndBroadcast = async (io, careCircleId) => {
  const room = io.sockets.adapter.rooms.get(careCircleId.toString());
  const onlineUserIds = [];
  
  if (room) {
    for (const socketId of room) {
      const clientSocket = io.sockets.sockets.get(socketId);
      if (clientSocket && clientSocket.user) {
        const userId = clientSocket.user.userId;
        if (!onlineUserIds.includes(userId)) {
          onlineUserIds.push(userId);
        }
      }
    }
  }

  // Broadcast the list of online user IDs to all sockets in this care circle room
  io.to(careCircleId.toString()).emit('presence:update', onlineUserIds);
};

const socketHandler = (io) => {
  // Authentication middleware for Socket.io connections
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    
    if (!token) {
      return next(new Error('Authentication error: Access Token required.'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      socket.user = decoded; // Attach user details (userId, email)
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid or expired Access Token.'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id} (User: ${socket.user.userId})`);

    // Handle caregiver joining a Care Circle room
    socket.on('join-circle', async ({ careCircleId }) => {
      if (!careCircleId) return;

      try {
        const circle = await CareCircle.findById(careCircleId);
        if (!circle) {
          return socket.emit('error', 'Care Circle not found.');
        }

        // Verify user is in the circle's member list
        const isMember = circle.members.some(
          m => m.userId.toString() === socket.user.userId.toString()
        );

        if (!isMember) {
          console.warn(`[SOCKET SECURITY ALERT]: User ${socket.user.userId} attempted unauthorized join to circle ${careCircleId}`);
          return socket.emit('error', 'Access denied. You are not a member of this Care Circle.');
        }

        // Join the circle-specific socket room for targeted broadcasts
        socket.join(careCircleId.toString());
        socket.careCircleId = careCircleId;
        console.log(`Socket ${socket.id} joined Care Circle Room: ${careCircleId}`);

        // Recalculate presence list and broadcast to all members in the room
        await updatePresenceAndBroadcast(io, careCircleId);
      } catch (err) {
        console.error('Socket join-circle error:', err);
        socket.emit('error', 'Internal server error during socket room join.');
      }
    });

    // Handle caregiver leaving a Care Circle room (e.g., when switching active circles)
    socket.on('leave-circle', async ({ careCircleId }) => {
      if (!careCircleId) return;

      socket.leave(careCircleId.toString());
      console.log(`Socket ${socket.id} left Care Circle Room: ${careCircleId}`);

      // Recalculate presence for the room left
      await updatePresenceAndBroadcast(io, careCircleId);
      socket.careCircleId = null;
    });

    // Handle disconnection
    socket.on('disconnect', async () => {
      console.log(`Socket disconnected: ${socket.id}`);
      if (socket.careCircleId) {
        await updatePresenceAndBroadcast(io, socket.careCircleId);
      }
    });
  });
};

module.exports = socketHandler;
