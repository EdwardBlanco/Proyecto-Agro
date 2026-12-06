/**
 * Servicio de predios, catálogo territorial y vista de ciclos conectado a Supabase.
 */
import { getActivePinia } from 'pinia'
import { supabase } from '@/services/supabase'
import { applyFarmIdMigrationToData } from '@/services/mappers'
import { batchUpdateStorage, getRecords } from '@/services/storage'
import { useAuthStore } from '@/stores/auth'

function upsertFarmInStorage(mappedFarm) {
  if (!mappedFarm?.id) return
  batchUpdateStorage((storageData) => {
    const current = Array.isArray(storageData.farms) ? storageData.farms : []
    const idx = current.findIndex((f) => String(f.id) === String(mappedFarm.id))
    if (idx >= 0) {
      current[idx] = { ...current[idx], ...mappedFarm }
    } else {
      current.push(mappedFarm)
    }
    storageData.farms = current
  })
}

function mapSupabaseFarmToFrontend(row, extra = {}) {
  if (!row) return null
  const isActive = row.activo !== false
  return {
    id: row.id,
    code: row.codigo_ica || '',
    name: row.nombre || '',
    municipality: row.municipio || extra.municipality || 'San Gil',
    department: row.departamento || extra.department || 'Santander',
    totalAreaHa: Number(row.area_total_ha ?? 0),
    latitude: row.latitud ?? extra.latitude ?? null,
    longitude: row.longitud ?? extra.longitude ?? null,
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

function mapFrontendFarmToSupabase(formFarm, isCreate = false) {
  const payload = {}
  if (formFarm.code !== undefined || isCreate) {
    payload.codigo_ica = String(formFarm.code || '').trim()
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
  if (formFarm.totalAreaHa !== undefined || isCreate) {
    payload.area_total_ha = Number(formFarm.totalAreaHa ?? 0)
  }
  if (formFarm.latitude !== undefined) {
    payload.latitud = formFarm.latitude === '' || formFarm.latitude === null ? null : Number(formFarm.latitude)
  }
  if (formFarm.longitude !== undefined) {
    payload.longitud = formFarm.longitude === '' || formFarm.longitude === null ? null : Number(formFarm.longitude)
  }
  if (formFarm.active !== undefined || formFarm.status !== undefined) {
    payload.activo = formFarm.status !== undefined
      ? formFarm.status === 'Activo'
      : Boolean(formFarm.active)
  }
  return payload
}

/**
 * Consulta los predios visibles según RLS (usuarios_predios) y migra referencias locales si aplica.
 */
export async function fetchFarms() {
  const { data: rows, error } = await supabase
    .from('predios')
    .select('id, codigo_ica, nombre, municipio, departamento, area_total_ha, latitud, longitud, propietario_id, activo, creado_en')
    .order('nombre', { ascending: true })

  if (error) throw new Error(error.message)

  const previousFarms = getRecords('farms')
  const idMigrationMap = new Map()
  const mapped = []

  for (const row of rows || []) {
    const previousMatch = previousFarms.find(
      (f) => String(f.id) === String(row.id) ||
        (row.nombre && String(f.name || '').trim().toLowerCase() === String(row.nombre).trim().toLowerCase())
    )

    const mappedFarm = mapSupabaseFarmToFrontend(row, previousMatch || {})
    if (previousMatch && previousMatch.id && previousMatch.id !== mappedFarm.id) {
      idMigrationMap.set(previousMatch.id, mappedFarm.id)
    }
    mapped.push(mappedFarm)
  }

  batchUpdateStorage((storageData) => {
    storageData.farms = mapped
    if (idMigrationMap.size > 0) {
      applyFarmIdMigrationToData(storageData, idMigrationMap)
    }
  })

  try {
    if (getActivePinia()) {
      const auth = useAuthStore()
      if (auth.currentUser) {
        const visibleIds = mapped.map((f) => f.id)
        auth.currentUser = {
          ...auth.currentUser,
          farms: visibleIds
        }
      }
    }
  } catch {
    // Store no activo
  }

  return mapped
}

/**
 * Crea un predio en Supabase. El trigger de BD asigna propietario_id y vincula al admin en usuarios_predios.
 */
export async function createFarm(formFarm) {
  const payload = mapFrontendFarmToSupabase(formFarm, true)
  const { data: created, error } = await supabase
    .from('predios')
    .insert(payload)
    .select()
    .single()

  if (error) throw new Error(error.message)

  const mapped = mapSupabaseFarmToFrontend(created, formFarm)
  upsertFarmInStorage(mapped)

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

/**
 * Actualiza un predio existente en Supabase (solo permitido por RLS para el admin_productor dueño).
 */
export async function updateFarm(id, formFarm) {
  const payload = mapFrontendFarmToSupabase(formFarm, false)
  const { data: updated, error } = await supabase
    .from('predios')
    .update(payload)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  const mapped = mapSupabaseFarmToFrontend(updated, formFarm)
  upsertFarmInStorage(mapped)
  return mapped
}

/**
 * Activa o desactiva un predio en Supabase.
 */
export async function changeFarmStatus(id, active) {
  const { data: updated, error } = await supabase
    .from('predios')
    .update({ activo: Boolean(active) })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  const mapped = mapSupabaseFarmToFrontend(updated)
  upsertFarmInStorage(mapped)
  return mapped
}

/**
 * Catálogo territorial: departamentos y municipios (Santander / San Gil por defecto).
 */
export async function fetchDepartmentsAndMunicipalities() {
  const [{ data: departamentos, error: depErr }, { data: municipios, error: munErr }] = await Promise.all([
    supabase.from('departamentos').select('id, codigo_dane, nombre').order('nombre', { ascending: true }),
    supabase.from('municipios').select('id, departamento_id, codigo_dane, nombre, es_por_defecto').order('nombre', { ascending: true })
  ])

  if (depErr) throw new Error(depErr.message)
  if (munErr) throw new Error(munErr.message)

  return {
    departamentos: departamentos || [],
    municipios: municipios || []
  }
}

/**
 * Consulta los ciclos productivos enriquecidos con su lote y predio desde vista_ciclos_predio.
 */
export async function fetchCyclesWithFarmContext(predioId = null) {
  let query = supabase
    .from('vista_ciclos_predio')
    .select('*')
    .order('fecha_inicio', { ascending: false })

  if (predioId) {
    query = query.eq('predio_id', predioId)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data || []
}

export default {
  fetchFarms,
  createFarm,
  updateFarm,
  changeFarmStatus,
  fetchDepartmentsAndMunicipalities,
  fetchCyclesWithFarmContext
}
