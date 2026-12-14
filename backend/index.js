import 'dotenv/config';
import app from './src/app.js';
import { testDatabaseConnection } from './src/config/db.js';
import config from './src/config/env.js';

const PORT = config.port || 3000;

// En servidor tradicional (local, Render, Railway, VPS) levanta Express escuchando en PORT.
// En Vercel Serverless Functions exporta `app` directamente y el pool pg se conecta bajo demanda.
if (!process.env.VERCEL && config.nodeEnv !== 'test') {
  testDatabaseConnection()
    .then((ok) => {
      if (!ok) {
        console.warn('[server] Iniciando sin conexión activa a PostgreSQL. Verifica DATABASE_URL.');
      }
      app.listen(PORT, () => {
        console.log(`SENAagro API v1 corriendo en http://localhost:${PORT}`);
      });
    })
    .catch((error) => {
      console.error('[server] Error al verificar conexión inicial PostgreSQL:', error.message);
      app.listen(PORT, () => {
        console.log(`SENAagro API v1 corriendo en http://localhost:${PORT} (BD pendiente)`);
      });
    });
}

export default app;
