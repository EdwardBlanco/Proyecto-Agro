import { ZodError } from 'zod';
import AppError from '../shared/errors/AppError.js';

export function validateZod(schemas = {}) {
  return (req, res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        const details = error.issues.map((issue) => ({
          campo: issue.path.join('.') || 'root',
          mensaje: issue.message
        }));
        return next(
          new AppError(
            details[0]?.mensaje || 'Datos de entrada no válidos.',
            400,
            'VALIDATION_ERROR',
            details
          )
        );
      }
      return next(error);
    }
  };
}

export default validateZod;
