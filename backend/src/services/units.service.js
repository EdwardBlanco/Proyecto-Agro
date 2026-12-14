import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';
import unitsRepository from '../repositories/units.repository.js';

function normalizeAreaM2(payload) {
  if (payload.area_m2 !== undefined && payload.area_m2 !== null) {
    return Number(payload.area_m2);
  }
  if (payload.area_ha !== undefined && payload.area_ha !== null) {
    return Number((Number(payload.area_ha) * 10000).toFixed(2));
  }
  return undefined;
}

export async function listUnits({ user, predio_id, tipo_explotacion, estado, q, page = 1, limit = 20 }) {
  const { items, total } = await unitsRepository.listUnits({
    user,
    predio_id,
    tipo_explotacion,
    estado,
    q,
    page,
    limit
  });

  return {
    items,
    meta: { page, limit, total }
  };
}

export async function getUnitById(id, user) {
  const unit = await unitsRepository.findUnitById(id, user);
  if (!unit) {
    throw new AppError('Unidad productiva no encontrada o sin acceso autorizado.', 404, 'UNIT_NOT_FOUND');
  }
  return unit;
}

export async function createUnit(payload, user, ipOrigen = null) {
  const farm = await unitsRepository.findAccessibleFarmById(payload.predio_id, user.id);
  if (!farm) {
    throw new AppError('Predio no encontrado o sin acceso autorizado.', 404, 'FARM_NOT_FOUND');
  }

  const areaM2 = normalizeAreaM2(payload);
  const normalizedPayload = {
    ...payload,
    area_m2: areaM2 ?? 0
  };
  delete normalizedPayload.area_ha;

  const created = await unitsRepository.createUnit(normalizedPayload);

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'UNIT_CREATE',
    entidad: 'unidades_productivas',
    entidadId: created.id,
    datosDespues: {
      predio_id: created.predio_id,
      codigo: created.codigo,
      nombre: created.nombre,
      tipo_explotacion: created.tipo_explotacion,
      area_m2: created.area_m2
    },
    ipOrigen
  });

  return created;
}

export async function updateUnit(id, payload, user, ipOrigen = null) {
  const existing = await unitsRepository.findUnitById(id, user);
  if (!existing) {
    throw new AppError('Unidad productiva no encontrada o sin acceso autorizado.', 404, 'UNIT_NOT_FOUND');
  }

  const areaM2 = normalizeAreaM2(payload);
  const normalizedPayload = {
    ...payload,
    ...(areaM2 !== undefined ? { area_m2: areaM2 } : {})
  };
  delete normalizedPayload.area_ha;

  const updated = await unitsRepository.updateUnit(id, normalizedPayload, user.id);
  if (!updated) {
    throw new AppError('Unidad productiva no encontrada o sin acceso autorizado.', 404, 'UNIT_NOT_FOUND');
  }

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'UNIT_UPDATE',
    entidad: 'unidades_productivas',
    entidadId: id,
    datosAntes: {
      codigo: existing.codigo,
      nombre: existing.nombre,
      tipo_explotacion: existing.tipo_explotacion,
      estado: existing.estado
    },
    datosDespues: normalizedPayload,
    ipOrigen
  });

  return updated;
}

export default {
  listUnits,
  getUnitById,
  createUnit,
  updateUnit
};
