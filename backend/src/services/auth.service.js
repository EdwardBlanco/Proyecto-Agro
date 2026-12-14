import bcrypt from 'bcryptjs';
import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  verifyRefreshToken
} from '../middlewares/validateJwt.js';

function sanitizeUser(user, farmIds = []) {
  return {
    id: user.id,
    nombre_completo: user.nombre_completo,
    correo: user.correo,
    rol: user.rol,
    telefono: user.telefono || null,
    fecha_vencimiento_epp: user.fecha_vencimiento_epp || null,
    activo: user.activo !== false,
    predios_asignados: farmIds
  };
}

function computeRefreshExpiryDate() {
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

export async function login({ correo, contrasena, userAgent = null, ipOrigen = null }) {
  const user = await authRepository.findUserByEmail(correo);
  if (!user) {
    throw new AppError('Correo o contraseña incorrectos.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.activo) {
    throw new AppError(
      'Tu cuenta se encuentra inactiva. Contacta al administrador.',
      401,
      'AUTH_USER_INACTIVE'
    );
  }

  const validPassword = await bcrypt.compare(String(contrasena), user.password_hash);
  if (!validPassword) {
    throw new AppError('Correo o contraseña incorrectos.', 401, 'INVALID_CREDENTIALS');
  }

  const farmIds = await authRepository.findUserFarmIds(user.id);
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user.id);
  const refreshHash = hashRefreshToken(refreshToken);

  await authRepository.createSession({
    usuarioId: user.id,
    refreshTokenHash: refreshHash,
    expiraEn: computeRefreshExpiryDate(),
    userAgent,
    ipOrigen
  });

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'AUTH_LOGIN',
    entidad: 'perfiles_usuarios',
    entidadId: user.id,
    ipOrigen
  });

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    usuario: sanitizeUser(user, farmIds)
  };
}

export async function refresh({ refreshToken, userAgent = null, ipOrigen = null }) {
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Token de refresco inválido o expirado.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const oldHash = hashRefreshToken(refreshToken);
  const activeSession = await authRepository.findActiveSessionByHash(oldHash);
  if (!activeSession || activeSession.usuario_id !== decoded.sub) {
    throw new AppError('Sesión revocada o expirada.', 401, 'SESSION_REVOKED');
  }

  const user = await authRepository.findUserById(activeSession.usuario_id);
  if (!user || !user.activo) {
    await authRepository.revokeSessionByHash(oldHash);
    throw new AppError('Usuario inactivo o inexistente.', 401, 'AUTH_USER_INACTIVE');
  }

  // Rotación del refresh token
  await authRepository.revokeSessionByHash(oldHash);
  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user.id);
  await authRepository.createSession({
    usuarioId: user.id,
    refreshTokenHash: hashRefreshToken(newRefreshToken),
    expiraEn: computeRefreshExpiryDate(),
    userAgent,
    ipOrigen
  });

  const farmIds = await authRepository.findUserFarmIds(user.id);
  return {
    access_token: newAccessToken,
    refresh_token: newRefreshToken,
    token_type: 'Bearer',
    usuario: sanitizeUser(user, farmIds)
  };
}

export async function logout({ refreshToken = null, userId = null, ipOrigen = null }) {
  if (refreshToken) {
    await authRepository.revokeSessionByHash(hashRefreshToken(refreshToken));
  } else if (userId) {
    await authRepository.revokeAllUserSessions(userId);
  }

  if (userId) {
    await authRepository.logAudit({
      usuarioId: userId,
      accion: 'AUTH_LOGOUT',
      entidad: 'sesiones',
      entidadId: userId,
      ipOrigen
    });
  }

  return { revoked: true };
}

export async function getProfile(userId) {
  const user = await authRepository.findUserById(userId);
  if (!user) {
    throw new AppError('Perfil de usuario no encontrado.', 404, 'USER_NOT_FOUND');
  }
  const farmIds = await authRepository.findUserFarmIds(user.id);
  return sanitizeUser(user, farmIds);
}

export default {
  login,
  refresh,
  logout,
  getProfile
};
