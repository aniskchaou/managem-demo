const jwt = require('jsonwebtoken');

const setupSocket = (io) => {
  // Authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id} (user: ${socket.userId})`);

    // Join user-specific room
    socket.join(`user:${socket.userId}`);

    // Join project room
    socket.on('join:project', (projectId) => {
      socket.join(`project:${projectId}`);
    });

    socket.on('leave:project', (projectId) => {
      socket.leave(`project:${projectId}`);
    });

    // Join issue room
    socket.on('join:issue', (issueId) => {
      socket.join(`issue:${issueId}`);
    });

    socket.on('leave:issue', (issueId) => {
      socket.leave(`issue:${issueId}`);
    });

    // Typing indicator for comments
    socket.on('typing:start', ({ issueId }) => {
      socket.to(`issue:${issueId}`).emit('user:typing', { userId: socket.userId });
    });

    socket.on('typing:stop', ({ issueId }) => {
      socket.to(`issue:${issueId}`).emit('user:stop_typing', { userId: socket.userId });
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });
};

module.exports = { setupSocket };
