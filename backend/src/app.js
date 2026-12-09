import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import apiRoutes from './routes/apiRoutes.js';
import { initSchema } from './config/db.js';
import { seedDatabase } from './seed/seedData.js';

dotenv.config();

const app = express();

const allowedCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const corsOriginHandler = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (allowedCorsOrigins.length > 0) {
    return callback(null, allowedCorsOrigins.includes(origin));
  }
  return callback(null, process.env.NODE_ENV !== 'production' || origin.includes('localhost') || origin.includes('127.0.0.1'));
};

app.use(cors({
  origin: corsOriginHandler,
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

const DB_OPTIONAL_EXACT = new Set([
  '/health',
  '/payments/config',
  '/auth/login',
  '/auth/me',
  '/auth/logout',
  '/admin/onboarding'
]);

const DB_OPTIONAL_PREFIXES = [
  '/documents/',
  '/onboarding/',
  '/admin/onboarding/',
  '/admin/applications/',
  '/admin/documents/'
];

const isDbOptionalPath = (reqPath) =>
  DB_OPTIONAL_EXACT.has(reqPath) || DB_OPTIONAL_PREFIXES.some((p) => reqPath.startsWith(p));

// Attempt DB initialization; if DB is unavailable, allow only DB-optional / S3-backed routes and return 503 for DB-only routes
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
    if (!isDbOptionalPath(req.path)) {
      return res.status(503).json({
        success: false,
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database service is unavailable. Please ensure PostgreSQL is running.'
      });
    }
    return next();
  }
});

// API Routes
app.use('/api', apiRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found` });
});

// Global error handler (malformed JSON, upload limits, DB errors, and unhandled async rejections)
app.use((err, req, res, _next) => {
  if ((err instanceof SyntaxError && err.status === 400 && 'body' in err) || err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON request body.' });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'Uploaded file exceeds the 15MB size limit.' });
  }
  if (err?.code === 'ECONNREFUSED' || err?.code === 'ENOTFOUND' || err?.name === 'AggregateError') {
    return res.status(503).json({
      success: false,
      code: 'DATABASE_UNAVAILABLE',
      message: 'Database service is currently unavailable.'
    });
  }
  console.error('Unhandled API Error:', err?.stack || err?.message || err);
  const status = err?.status || err?.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: err?.message || 'Internal server error'
  });
});

export default app;
