import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const defaultCorsOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.trim().replace(/\/+$/, '')] : []),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : [])
];

const databaseUrl = (process.env.DATABASE_URL || '').trim();

const shouldUseSsl = (() => {
  if (process.env.DATABASE_SSL === 'true') return true;
  if (process.env.DATABASE_SSL === 'false') return false;
  return /supabase\.co|pooler\.supabase\.com|neon\.tech|render\.com|sslmode=require/i.test(databaseUrl);
})();

const jwtAccessSecret = (process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || '').trim();
const jwtRefreshSecret = (process.env.JWT_REFRESH_SECRET || jwtAccessSecret).trim();

if (isProduction && !jwtAccessSecret) {
  throw new Error('Falta variable obligatoria JWT_ACCESS_SECRET en producción.');
}

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv,
  isProduction,
  databaseUrl,
  databaseSsl: shouldUseSsl,
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean)
    : defaultCorsOrigins,
  jwtAccessSecret: jwtAccessSecret || 'dev-only-access-secret-change-me',
  jwtRefreshSecret: jwtRefreshSecret || 'dev-only-refresh-secret-change-me',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
};

export default config;
