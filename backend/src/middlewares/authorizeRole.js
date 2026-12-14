import AppError from '../shared/errors/AppError.js';

export const OFFICIAL_ROLES = [
  'admin_productor',
  'tecnico_agronomo',
  'operario_campo',
  'nodo_iot_system'
];

export const authorizeRole = (...allowedRoles) => {
  const roles = allowedRoles.flat().map((role) => String(role).toLowerCase());

  return (req, res, next) => {
    const user = req.user || req.usuario;
    if (!user || !user.rol) {
      return next(
        new AppError('No se encontró información de autenticación del usuario.', 401, 'AUTH_REQUIRED')
      );
    }

    const userRole = String(user.rol).toLowerCase();
    if (!roles.includes(userRole)) {
      return next(
        new AppError(
          `Acceso denegado: el rol '${userRole}' no tiene permisos para esta operación.`,
          403,
          'FORBIDDEN_ROLE'
        )
      );
    }

    return next();
  };
};

export default authorizeRole;
