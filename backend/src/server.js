import app from './app.js';
import { ensureDbReady } from './app.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await ensureDbReady();
  } catch (err) {
    console.error('Database initialization warning:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`V RIDE Backend Server (PostgreSQL/RDS) on port ${PORT}`);
    console.log(`API Base: http://localhost:${PORT}/api`);
    console.log(`Health Check: http://localhost:${PORT}/api/health`);
    console.log(`===============================================`);
  });
}

startServer();
