import AppError from '../shared/errors/AppError.js';
import authRepository from '../repositories/auth.repository.js';
import farmsRepository from '../repositories/farms.repository.js';

function normalizeAreaM2(payload) {
  if (payload.area_total_m2 !== undefined && payload.area_total_m2 !== null) {
    return Number(payload.area_total_m2);
  }
  if (payload.area_total_ha !== undefined && payload.area_total_ha !== null) {
    return Number((Number(payload.area_total_ha) * 10000).toFixed(2));
  }
  return undefined;
}

export async function listFarms({ user, activo, q, page = 1, limit = 20 }) {
  const { items, total } = await farmsRepository.listFarms({ user, activo, q, page, limit });
  return {
    items,
    meta: { page, limit, total }
  };
}

export async function getFarmById(id, user) {
  const farm = await farmsRepository.findFarmById(id, user);
  if (!farm) {
    throw new AppError('Predio no encontrado o sin acceso autorizado.', 404, 'FARM_NOT_FOUND');
  }
  return farm;
}

export async function createFarm(payload, user, ipOrigen = null) {
  const areaM2 = normalizeAreaM2(payload);
  const created = await farmsRepository.createFarm(
    {
      ...payload,
      area_total_m2: areaM2 ?? 0
    },
    user.id
  );

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'FARM_CREATE',
    entidad: 'predios',
    entidadId: created.id,
    datosDespues: { nombre: created.nombre, municipio: created.municipio, area_total_m2: created.area_total_m2 },
    ipOrigen
  });

  return created;
}

export async function updateFarm(id, payload, user, ipOrigen = null) {
  const areaM2 = normalizeAreaM2(payload);
  const normalizedPayload = {
    ...payload,
    ...(areaM2 !== undefined ? { area_total_m2: areaM2 } : {})
  };
  delete normalizedPayload.area_total_ha;

  const updated = await farmsRepository.updateFarm(id, normalizedPayload, user.id);
  if (!updated) {
    throw new AppError('Predio no encontrado o sin permisos de propietario.', 404, 'FARM_NOT_FOUND');
  }

  await authRepository.logAudit({
    usuarioId: user.id,
    accion: 'FARM_UPDATE',
    entidad: 'predios',
    entidadId: id,
    datosDespues: normalizedPayload,
    ipOrigen
  });

  return updated;
}

export async function changeFarmStatus(id, activo, user, ipOrigen = null) {
  return updateFarm(id, { activo: Boolean(activo) }, user, ipOrigen);
}

export async function getTerritorialCatalog() {
  return farmsRepository.listTerritorialCatalog();
}

export default {
  listFarms,
  getFarmById,
  createFarm,
  updateFarm,
  changeFarmStatus,
  getTerritorialCatalog
};
