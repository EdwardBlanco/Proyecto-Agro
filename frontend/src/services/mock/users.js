/**
 * Proveedor de opciones de usuarios responsables para selectores de formularios (RecordsPage.vue).
 * Sincroniza GET /api/v1/usuarios en segundo plano solo para ADMIN_PRODUCTOR.
 */
import { getActivePinia } from 'pinia'
import { getAuthToken } from '@/services/api'
import { getRecords } from '@/services/storage'
import { fetchUsers } from '@/services/users.service'
import { useAuthStore } from '@/stores/auth'

let syncPromise = null
let lastSyncedToken = null
let cachedRemoteUsers = null

export function resetResponsibleUsersSync() {
  syncPromise = null
  lastSyncedToken = null
  cachedRemoteUsers = null
}

export function getResponsibleUsers(role = null, valueField = 'id') {
  const token = getAuthToken()
  const activePinia = getActivePinia()
  const canSyncRemote = Boolean(
    token && activePinia && useAuthStore(activePinia).currentUser?.role === 'ADMIN_PRODUCTOR'
  )

  if (canSyncRemote && token !== lastSyncedToken && !syncPromise) {
    syncPromise = fetchUsers()
      .then((users) => {
        cachedRemoteUsers = users
        lastSyncedToken = token
      })
      .catch(() => {
        // Conservar registros previos si falla la sincronización
      })
      .finally(() => {
        syncPromise = null
      })
  } else if (!token) {
    lastSyncedToken = null
    cachedRemoteUsers = null
  }

  const source = Array.isArray(cachedRemoteUsers) ? cachedRemoteUsers : getRecords('users')
  return source
    .filter((user) => user.active)
    .filter((user) => !role || user.role === role)
    .map((user) => ({ label: user.name, value: user[valueField] }))
}
