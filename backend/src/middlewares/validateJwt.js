import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';

export function generateAccessToken(user) {
  const payload = {
    sub: user.id,
    rol: user.rol,
    correo: user.correo
  };

  return jwt.sign(payload, config.jwtAccessSecret, {
    expiresIn: config.jwtAccessExpiresIn
  });
}

export function generateRefreshToken(userId) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    { sub: userId, jti, type: 'refresh' },
    config.jwtRefreshSecret,
    { expiresIn: config.jwtRefreshExpiresIn }
  );
}

export function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function verifyRefreshToken(token) {
  const decoded = jwt.verify(token, config.jwtRefreshSecret);
  if (decoded?.type !== 'refresh' || !decoded?.sub) {
    throw new AppError('Token de refresco inválido.', 401, 'INVALID_REFRESH_TOKEN');
  }
  return decoded;
}

export async function validateJwt(req, res, next) {
  try {
    let token = req.header('x-token');

    if (!token && req.headers.authorization) {
      if (req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.slice(7).trim();
      } else {
        token = req.headers.authorization.trim();
      }
    }

    if (!token) {
      return next(
        new AppError(
          'Acceso denegado. No se proporcionó token de autenticación.',
          401,
          'AUTH_TOKEN_MISSING'
        )
      );
    }

    const decoded = jwt.verify(token, config.jwtAccessSecret);
    const userId = decoded.sub || decoded.id || decoded.uid;

    if (!userId) {
      return next(new AppError('Token de autenticación no válido.', 401, 'AUTH_TOKEN_INVALID'));
    }

    const user = await authRepository.findUserById(userId);
    if (!user) {
      return next(
        new AppError('El usuario asociado al token ya no existe.', 401, 'AUTH_USER_NOT_FOUND')
      );
    }

    if (!user.activo) {
      return next(
        new AppError('El usuario se encuentra inactivo. Acceso denegado.', 401, 'AUTH_USER_INACTIVE')
      );
    }

    const farmIds = await authRepository.findUserFarmIds(user.id);
    const sessionUser = {
      ...user,
      predios_asignados: farmIds
    };

    req.user = sessionUser;
    req.usuario = sessionUser;
    return next();
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      return next(new AppError('El token de autenticación ha expirado.', 401, 'AUTH_TOKEN_EXPIRED'));
    }
    if (error?.name === 'JsonWebTokenError') {
      return next(new AppError('Token de autenticación no válido.', 401, 'AUTH_TOKEN_INVALID'));
    }
    return next(error);
  }
}

export const authenticate = validateJwt;

export default validateJwt;
