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

// Attempt DB initialization; if DB is unavailable (e.g. RDS not yet configured), mark req.dbReady = false so S3 cloud store fallback can handle onboarding/auth/admin
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path.startsWith('/documents/')) {
    req.dbReady = false;
    try {
      if (process.env.DATABASE_URL || process.env.PGHOST) {
        await ensureDbReady();
        req.dbReady = true;
      }
    } catch {
      req.dbReady = false;
    }
    return next();
  }
  try {
    await ensureDbReady();
    req.dbReady = true;
    return next();
  } catch (err) {
    req.dbReady = false;
    console.warn('[DB_FALLBACK_ACTIVE]', {
      endpoint: req.originalUrl,
      detail: err.message
    });
    return next();
  }
});

// API Routes
app.use('/api', apiRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found` });
});

export default app;
