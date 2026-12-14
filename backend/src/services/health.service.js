import { testDatabaseConnection } from '../config/db.js';

export async function checkHealth() {
  const connected = await testDatabaseConnection();
  return {
    connected,
    data: {
      status: connected ? 'healthy' : 'unhealthy',
      db: connected ? 'connected' : 'disconnected',
      engine: 'postgresql',
      ts: new Date().toISOString()
    }
  };
}

export default {
  checkHealth
};
