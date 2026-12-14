/**
 * Servicio de usuarios conectado a SENAagro Backend API (/api/v1/usuarios).
 */
import { getActivePinia } from 'pinia'
import { apiGet, apiPatch, apiPost } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

function mapApiUserToFrontend(row) {
  if (!row) return null
  const eppExpiresAt = row.fecha_vencimiento_epp || null
  return {
    id: String(row.id ?? row._id ?? ''),
    name: row.nombre_completo ?? row.nombre ?? '',
    email: String(row.correo ?? '').trim().toLowerCase(),
    role: String(row.rol || 'operario_campo').toUpperCase(),
    phone: row.telefono || null,
    eppExpiresAt,
    eppStatus: eppExpiresAt && new Date(eppExpiresAt) >= new Date()
      ? 'Vigente'
      : 'Vencido / Sin registro',
    active: row.activo !== undefined ? Boolean(row.activo) : row.estado !== false,
    farms: Array.isArray(row.predios_asignados) ? row.predios_asignados.map(String) : []
  }
}

export async function fetchUsers(params = { limit: 100 }) {
  const data = await apiGet('/usuarios', { params })
  const rows = Array.isArray(data) ? data : data?.usuarios ?? data?.items ?? []
  const mapped = rows.map(mapApiUserToFrontend)

  try {
    if (getActivePinia()) {
      const auth = useAuthStore()
      if (auth.currentUser) {
        const synced = mapped.find((u) => u.id === auth.currentUser.id)
        if (synced) auth.currentUser = synced
      }
    }
  } catch {
    // Store no activo
  }

  return mapped
}

export async function createUser(formUser) {
  const payload = {
    nombre_completo: String(formUser.name || '').trim(),
    correo: String(formUser.email || '').trim().toLowerCase(),
    contrasena: String(formUser.password || formUser.contrasena || '').trim(),
    rol: String(formUser.role || 'OPERARIO_CAMPO').toLowerCase(),
    telefono: formUser.phone || null,
    fecha_vencimiento_epp: formUser.eppExpiresAt || null,
    activo: formUser.active !== false,
    predios_asignados: Array.isArray(formUser.farms) ? formUser.farms.map(String) : []
  }

  const created = await apiPost('/usuarios', payload)
  return mapApiUserToFrontend(created)
}

export async function updateUser(id, formUser) {
  const payload = {
    ...(formUser.name !== undefined ? { nombre_completo: String(formUser.name).trim() } : {}),
    ...(formUser.email !== undefined ? { correo: String(formUser.email).trim().toLowerCase() } : {}),
    ...(formUser.role !== undefined ? { rol: String(formUser.role).toLowerCase() } : {}),
    ...(formUser.phone !== undefined ? { telefono: formUser.phone || null } : {}),
    ...(formUser.eppExpiresAt !== undefined ? { fecha_vencimiento_epp: formUser.eppExpiresAt || null } : {}),
    ...(formUser.active !== undefined ? { activo: Boolean(formUser.active) } : {}),
    ...(Array.isArray(formUser.farms) ? { predios_asignados: formUser.farms.map(String) } : {})
  }

  const updated = await apiPatch(`/usuarios/${id}`, payload)
  return mapApiUserToFrontend(updated)
}

export async function changeUserStatus(id, active) {
  const updated = await apiPatch(`/usuarios/${id}/estado`, { activo: Boolean(active) })
  return mapApiUserToFrontend(updated)
}

export default {
  fetchUsers,
  createUser,
  updateUser,
  changeUserStatus
}
