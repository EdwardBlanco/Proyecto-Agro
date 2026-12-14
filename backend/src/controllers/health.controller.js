import healthService from '../services/health.service.js';
import { sendSuccess, sendError } from '../shared/http/response.js';

export const getHealth = async (req, res, next) => {
  try {
    const result = await healthService.checkHealth();
    if (!result.connected) {
      return sendError(
        res,
        'DB_UNAVAILABLE',
        'Base de datos PostgreSQL temporalmente no disponible.',
        503,
        result.data
      );
    }
    return sendSuccess(res, result.data, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  getHealth
};
