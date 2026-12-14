/**
 * Contrato uniforme de respuestas HTTP para SENAagro API v1 (Opción A):
 * - Éxito: { ok: true, data, meta? }
 * - Error: { ok: false, error: { code, message, details? } }
 */

export function sendSuccess(res, data = null, meta = null, statusCode = 200) {
  const payload = {
    ok: true,
    data
  };

  if (meta && typeof meta === 'object') {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

export function sendCreated(res, data = null, meta = null) {
  return sendSuccess(res, data, meta, 201);
}

export function sendError(res, code = 'INTERNAL_ERROR', message = 'Error interno del servidor', statusCode = 500, details = null) {
  const errorBody = {
    code,
    message
  };

  if (details !== null && details !== undefined) {
    errorBody.details = details;
  }

  return res.status(statusCode).json({
    ok: false,
    error: errorBody
  });
}

export default {
  sendSuccess,
  sendCreated,
  sendError
};
