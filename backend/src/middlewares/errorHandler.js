import { ZodError } from 'zod';
import config from '../config/env.js';
import AppError from '../shared/errors/AppError.js';
import { sendError } from '../shared/http/response.js';

export const errorHandler = (err, req, res, _next) => {
  let statusCode = err?.statusCode || 500;
  let code = err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  let message = err?.message || 'Error interno del servidor.';
  let details = err?.details || null;

  // Zod validation error
  if (err instanceof ZodError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    details = err.issues.map((issue) => ({
      campo: issue.path.join('.') || 'root',
      mensaje: issue.message
    }));
    message = details[0]?.mensaje || 'Datos de entrada no válidos.';
  }

  // JSON mal formado
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'JSON mal formado en el cuerpo de la solicitud.';
  }

  // Errores estándar de PostgreSQL (SQLSTATE)
  if (!(err instanceof AppError) && typeof err?.code === 'string') {
    if (err.code === '23505') {
      statusCode = 409;
      code = 'DUPLICATE_RESOURCE';
      message = 'Ya existe un registro con ese valor único.';
      details = err.detail ? { detail: err.detail } : null;
    } else if (err.code === '23503') {
      statusCode = 422;
      code = 'INVALID_REFERENCE';
      message = 'Referencia a un registro relacionado inexistente.';
      details = err.detail ? { detail: err.detail } : null;
    } else if (err.code === '22P02') {
      statusCode = 400;
      code = 'INVALID_IDENTIFIER';
      message = 'Formato de identificador o parámetro inválido.';
    } else if (err.code === '23514') {
      statusCode = 422;
      code = 'CONSTRAINT_VIOLATION';
      message = 'El dato enviado incumple una restricción de dominio.';
    } else if (err.code === 'P0001') {
      statusCode = 409;
      code = 'BUSINESS_RULE_VIOLATION';
      message = err.message || 'Regla de negocio bloqueada por la base de datos.';
    }
  }

  // JWT
  if (err?.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'AUTH_TOKEN_INVALID';
    message = 'Token de autenticación no válido.';
  } else if (err?.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'AUTH_TOKEN_EXPIRED';
    message = 'El token de autenticación ha expirado.';
  }

  // CORS rechazado
  if (typeof err?.message === 'string' && err.message.startsWith('Origen CORS no permitido')) {
    statusCode = 403;
    code = 'CORS_NOT_ALLOWED';
  }

  if (statusCode >= 500 && config.nodeEnv !== 'test') {
    console.error('[Error Handler]', err);
  }

  return sendError(res, code, message, statusCode, details);
};

export default errorHandler;
