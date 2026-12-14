import express from 'express';
import cors from 'cors';

import config from './config/env.js';
import AppError from './shared/errors/AppError.js';
import errorHandler from './middlewares/errorHandler.js';
import { sendSuccess } from './shared/http/response.js';

import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import farmsRoutes from './routes/farms.routes.js';
import unitsRoutes from './routes/units.routes.js';
import alertsRoutes from './routes/alerts.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';

const app = express();

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowed = Array.isArray(config.corsOrigin) ? config.corsOrigin : [config.corsOrigin];
    if (allowed.includes(origin)) {
      return callback(null, true);
    }
    return callback(new AppError(`Origen CORS no permitido: ${origin}`, 403, 'CORS_NOT_ALLOWED'));
  },
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  return sendSuccess(res, {
    service: 'SENAagro API v1',
    engine: 'postgresql',
    health: '/api/v1/health'
  });
});

// Healthchecks públicos (/api/health y /api/v1/health)
app.use('/api/health', healthRoutes);
app.use('/api/v1/health', healthRoutes);

// Rutas de negocio API v1
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/usuarios', usersRoutes);
app.use('/api/v1/predios', farmsRoutes);
app.use('/api/v1/unidades', unitsRoutes);
app.use('/api/v1/alertas', alertsRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);

// Manejo 404 uniforme
app.all('*', (req, res, next) => {
  return next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
});

app.use(errorHandler);

export default app;
