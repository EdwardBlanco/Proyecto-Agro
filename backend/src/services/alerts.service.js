import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';
import alertsRepository from '../repositories/alerts.repository.js';

export async function listAlerts({ user, leida, severidad, predio_id, unidad_id, page = 1, limit = 20 }) {
  const { items, total } = await alertsRepository.listAlerts({
    user,
    leida,
    severidad,
    predio_id,
    unidad_id,
    page,
    limit
  });

  return {
    items,
    meta: { page, limit, total }
  };
}

export async function markAlertAsRead(id, user, ipOrigen = null) {
  const existing = await alertsRepository.findAlertById(id, user);
  if (!existing) {
    throw new AppError('Alerta no encontrada o sin acceso autorizado.', 404, 'ALERT_NOT_FOUND');
  }

  const updated = await alertsRepository.markAlertAsRead(id, user);
  if (!updated) {
    throw new AppError('Alerta no encontrada o sin acceso autorizado.', 404, 'ALERT_NOT_FOUND');
  }

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'ALERT_MARK_READ',
    entidad: 'alertas',
    entidadId: id,
    datosAntes: { leida: existing.leida, leida_en: existing.leida_en },
    datosDespues: { leida: updated.leida, leida_en: updated.leida_en },
    ipOrigen
  });

  return updated;
}

export default {
  listAlerts,
  markAlertAsRead
};
