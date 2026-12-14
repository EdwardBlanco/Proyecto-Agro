/**
 * Servicio de predios y catálogo territorial conectado a SENAagro Backend API (/api/v1/predios).
 */
import { getActivePinia } from 'pinia'
import { apiGet, apiPatch, apiPost } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

function mapApiFarmToFrontend(row, extra = {}) {
  if (!row) return null
  const isActive = row.activo !== undefined ? Boolean(row.activo) : row.estado !== false
  const areaM2 = Number(row.area_total_m2 ?? row.area_m2 ?? 0)
  const totalAreaHa = row.area_total_ha !== undefined
    ? Number(row.area_total_ha)
    : Number((areaM2 / 10000).toFixed(4))

  return {
    id: String(row.id ?? row._id ?? ''),
    code: row.codigo_ica || '',
    name: row.nombre || '',
    municipality: row.municipio || extra.municipality || 'San Gil',
    department: row.departamento || extra.department || 'Santander',
    areaM2,
    area: totalAreaHa,
    totalAreaHa,
    latitude: row.latitud !== undefined && row.latitud !== null ? Number(row.latitud) : extra.latitude ?? null,
    longitude: row.longitud !== undefined && row.longitud !== null ? Number(row.longitud) : extra.longitude ?? null,
    owner: row.propietario_id || extra.owner || null,
    active: isActive,
    status: isActive ? 'Activo' : 'Inactivo',
    createdAt: row.creado_en || null,
    ...(extra.image !== undefined ? { image: extra.image } : {}),
    ...(extra.landUse !== undefined ? { landUse: extra.landUse } : {}),
    ...(extra.waterSources !== undefined ? { waterSources: extra.waterSources } : {}),
    ...(extra.environmentNotes !== undefined ? { environmentNotes: extra.environmentNotes } : {}),
    ...(extra.documentReferences !== undefined ? { documentReferences: extra.documentReferences } : {})
  }
}

function mapFrontendFarmToApi(formFarm, isCreate = false) {
  const payload = {}
  if (formFarm.code !== undefined || isCreate) {
    payload.codigo_ica = String(formFarm.code || '').trim() || null
  }
  if (formFarm.name !== undefined || isCreate) {
    payload.nombre = String(formFarm.name || '').trim()
  }
  if (formFarm.municipality !== undefined || isCreate) {
    payload.municipio = String(formFarm.municipality || 'San Gil').trim()
  }
  if (formFarm.department !== undefined || isCreate) {
    payload.departamento = String(formFarm.department || 'Santander').trim()
  }

  if (formFarm.areaM2 !== undefined && formFarm.areaM2 !== null && formFarm.areaM2 !== '') {
    payload.area_total_m2 = Number(formFarm.areaM2)
  } else if (formFarm.totalAreaHa !== undefined || formFarm.area !== undefined || isCreate) {
    const ha = Number(formFarm.totalAreaHa ?? formFarm.area ?? 0)
    payload.area_total_m2 = Number.isFinite(ha) && ha >= 0 ? Number((ha * 10000).toFixed(2)) : 0
  }

  if (formFarm.latitude !== undefined) {
    payload.latitud = formFarm.latitude === '' || formFarm.latitude === null ? null : Number(formFarm.latitude)
  }
  if (formFarm.longitude !== undefined) {
    payload.longitud = formFarm.longitude === '' || formFarm.longitude === null ? null : Number(formFarm.longitude)
  }
  if (formFarm.active !== undefined || formFarm.status !== undefined) {
    payload.activo = formFarm.status !== undefined
      ? formFarm.status !== 'Inactivo'
      : Boolean(formFarm.active)
  }
  return payload
}

export async function fetchFarms(params = { limit: 100 }) {
  const data = await apiGet('/predios', { params })
  const rows = Array.isArray(data) ? data : data?.predios ?? data?.items ?? []
  const mapped = rows.map((row) => mapApiFarmToFrontend(row))

  try {
    if (getActivePinia()) {
      const auth = useAuthStore()
      if (auth.currentUser) {
        auth.currentUser = {
          ...auth.currentUser,
          farms: mapped.map((f) => f.id)
        }
      }
    }
  } catch {
    // Store no activo
  }

  return mapped
}

export async function createFarm(formFarm) {
  const payload = mapFrontendFarmToApi(formFarm, true)
  const created = await apiPost('/predios', payload)
  const mapped = mapApiFarmToFrontend(created, formFarm)

  try {
    if (getActivePinia()) {
      const auth = useAuthStore()
      if (auth.currentUser && Array.isArray(auth.currentUser.farms)) {
        auth.currentUser = {
          ...auth.currentUser,
          farms: Array.from(new Set([...auth.currentUser.farms, mapped.id]))
        }
      }
    }
  } catch {
    // Store no activo
  }

  return mapped
}

export async function updateFarm(id, formFarm) {
  const payload = mapFrontendFarmToApi(formFarm, false)
  const updated = await apiPatch(`/predios/${id}`, payload)
  return mapApiFarmToFrontend(updated, formFarm)
}

export async function changeFarmStatus(id, active) {
  const updated = await apiPatch(`/predios/${id}/estado`, { activo: Boolean(active) })
  return mapApiFarmToFrontend(updated)
}

export async function fetchDepartmentsAndMunicipalities() {
  const catalog = await apiGet('/predios/catalogo-territorial')
  return {
    departamentos: catalog?.departamentos || [],
    municipios: catalog?.municipios || []
  }
}

export default {
  fetchFarms,
  createFarm,
  updateFarm,
  changeFarmStatus,
  fetchDepartmentsAndMunicipalities
}
