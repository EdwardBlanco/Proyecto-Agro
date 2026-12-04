import express from 'express';
import cors from 'cors';

import config from './config/env.js';
import { connectDB, getDatabaseStatus } from './config/db.js';
import { seedDemoUsers } from './config/seed.js';
import AppError from './shared/errors/AppError.js';
import errorHandler from './middlewares/errorHandler.js';

// Rutas de la aplicación
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import farmsRoutes from './routes/farms.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';

const app = express();
let seededInRuntime = false;

async function ensureServerlessDatabase() {
  if (!process.env.VERCEL) return true;
  const conn = await connectDB();
  if (!conn) return false;
  if (!seededInRuntime && config.nodeEnv !== 'test') {
    seededInRuntime = true;
    try {
      await seedDemoUsers();
    } catch (error) {
      seededInRuntime = false;
      console.error('Error al inicializar usuarios demo:', error.message);
    }
  }
  return getDatabaseStatus() === 'connected';
}

// Middlewares base (sin morgan ni helmet según directriz de requerimiento)
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowed = Array.isArray(config.corsOrigin) ? config.corsOrigin : [config.corsOrigin];
    if (allowed.includes('*') || allowed.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origen CORS no permitido: ${origin}`));
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ruta raíz informativa del servicio API
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'SENAagro API v1',
    health: '/api/v1/health'
  });
});

// En Vercel, inicializa conexión bajo demanda antes de atender rutas de negocio
app.use('/api/v1/health', async (req, res, next) => {
  if (process.env.VERCEL) {
    await ensureServerlessDatabase();
  }
  next();
}, healthRoutes);

const requireDatabaseOnVercel = async (req, res, next) => {
  if (!process.env.VERCEL) return next();
  const ready = await ensureServerlessDatabase();
  if (!ready) {
    return next(new AppError('Base de datos MongoDB no conectada. Configura MONGODB_URI en Vercel.', 503));
  }
  return next();
};

// Montaje de rutas de la API v1 (se conservan rutas HTTP en español por contrato)
app.use('/api/v1/auth', requireDatabaseOnVercel, authRoutes);
app.use('/api/v1/usuarios', requireDatabaseOnVercel, usersRoutes);
app.use('/api/v1/predios', requireDatabaseOnVercel, farmsRoutes);
app.use('/api/v1/dashboard', requireDatabaseOnVercel, dashboardRoutes);

// Manejo de rutas inexistentes (404)
app.all('*', (req, res, next) => {
  next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404));
});

// Middleware global de manejo de errores
app.use(errorHandler);

export default app;
