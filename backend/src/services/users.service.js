import bcrypt from 'bcryptjs';
import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';
import usersRepository from '../repositories/users.repository.js';

export async function listUsers({ rol, activo, q, page = 1, limit = 20 }) {
  const { items, total } = await usersRepository.listUsers({ rol, activo, q, page, limit });
  return {
    items,
    meta: { page, limit, total }
  };
}

export async function getUserById(id) {
  const user = await usersRepository.findUserByIdWithFarms(id);
  if (!user) {
    throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
  }
  return user;
}

export async function createUser(payload, actorId = null, ipOrigen = null) {
  const existing = await authRepository.findUserByEmail(payload.correo);
  if (existing) {
    throw new AppError('Ya existe un usuario registrado con ese correo electrónico.', 409, 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await bcrypt.hash(String(payload.contrasena), 10);
  const created = await usersRepository.createUserWithFarms({
    nombreCompleto: payload.nombre_completo,
    correo: payload.correo,
    passwordHash,
    rol: payload.rol,
    telefono: payload.telefono ?? null,
    fechaVencimientoEpp: payload.fecha_vencimiento_epp ?? null,
    activo: payload.activo !== false,
    prediosAsignados: payload.predios_asignados || []
  });

  await authRepository.logAudit({
    usuarioId: actorId,
    accion: 'USER_CREATE',
    entidad: 'perfiles_usuarios',
    entidadId: created.id,
    datosDespues: { correo: created.correo, rol: created.rol, predios_asignados: created.predios_asignados },
    ipOrigen
  });

  return created;
}

export async function updateUser(id, payload, actorId = null, ipOrigen = null) {
  const existing = await usersRepository.findUserByIdWithFarms(id);
  if (!existing) {
    throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
  }

  const updated = await usersRepository.updateUserWithFarms(
    id,
    {
      nombre_completo: payload.nombre_completo,
      correo: payload.correo,
      rol: payload.rol,
      telefono: payload.telefono,
      fecha_vencimiento_epp: payload.fecha_vencimiento_epp,
      activo: payload.activo
    },
    payload.predios_asignados
  );

  await authRepository.logAudit({
    usuarioId: actorId,
    accion: 'USER_UPDATE',
    entidad: 'perfiles_usuarios',
    entidadId: id,
    datosAntes: { rol: existing.rol, activo: existing.activo },
    datosDespues: { rol: updated.rol, activo: updated.activo, predios_asignados: updated.predios_asignados },
    ipOrigen
  });

  return updated;
}

export async function changeUserStatus(id, activo, actorId = null, ipOrigen = null) {
  const updated = await updateUser(id, { activo: Boolean(activo) }, actorId, ipOrigen);
  if (!activo) {
    await authRepository.revokeAllUserSessions(id);
  }
  return updated;
}

export async function changePassword(userId, contrasenaActual, contrasenaNueva, ipOrigen = null) {
  const user = await authRepository.findUserById(userId);
  if (!user) {
    throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');
  }

  const matches = await bcrypt.compare(String(contrasenaActual), user.password_hash);
  if (!matches) {
    throw new AppError('La contraseña actual es incorrecta.', 401, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await bcrypt.hash(String(contrasenaNueva), 10);
  await authRepository.updateUserPassword(userId, newHash);
  await authRepository.revokeAllUserSessions(userId);

  await authRepository.logAudit({
    usuarioId: userId,
    accion: 'USER_CHANGE_PASSWORD',
    entidad: 'perfiles_usuarios',
    entidadId: userId,
    ipOrigen
  });

  return { updated: true };
}

export default {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  changeUserStatus,
  changePassword
};
