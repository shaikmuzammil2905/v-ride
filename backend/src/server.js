import http from 'http';
import app, { ensureDbReady } from './app.js';
import { initSocket } from './config/socket.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await ensureDbReady();
  } catch (err) {
    console.error('Database initialization warning:', err.message);
  }

  const httpServer = http.createServer(app);
  initSocket(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`V RIDE Backend Server (PostgreSQL + Socket.io) on port ${PORT}`);
    console.log(`API Base: http://localhost:${PORT}/api`);
    console.log(`Health Check: http://localhost:${PORT}/api/health`);
    console.log(`===============================================`);
  });
}

startServer();
