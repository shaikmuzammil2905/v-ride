import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import apiRoutes from './routes/apiRoutes.js';
import { initSchema } from './config/db.js';
import { seedDatabase } from './seed/seedData.js';

dotenv.config();

const app = express();

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

let dbInitPromise = null;
export async function ensureDbReady() {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await initSchema();
      await seedDatabase();
    })().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    await ensureDbReady();
    res.json({
      status: 'online',
      database: 'connected',
      app: 'V RIDE Centralized API (PostgreSQL / RDS)',
      version: '2.1.0',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      error: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Ensure DB schema is ready for API routes (allow /api/health & /api/documents/* to handle S3 independently if DB is cold)
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path.startsWith('/documents/')) {
    return next();
  }
  try {
    await ensureDbReady();
    return next();
  } catch (err) {
    console.error('[DB_INIT_ERROR]', {
      endpoint: req.originalUrl,
      operation: 'db_init',
      category: 'database_connection',
      status: 503,
      detail: err.message
    });
    return res.status(503).json({
      success: false,
      message: 'Service is temporarily unavailable. Please try again.'
    });
  }
});

// API Routes
app.use('/api', apiRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found` });
});

export default app;
