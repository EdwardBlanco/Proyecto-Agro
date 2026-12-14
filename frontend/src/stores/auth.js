import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  apiGet,
  apiPost,
  clearAuthToken,
  clearRefreshToken,
  getAuthToken,
  getRefreshToken,
  setAuthToken,
  setRefreshToken
} from '@/services/api'
import { normalizeLoginEmail } from '@/services/mappers'

export const SESSION_KEY = 'agrogestion.session.v1'

function mapBackendRoleToSessionRole(rawRole) {
  const normalized = String(rawRole || '').trim().toLowerCase()
  if (['admin_productor', 'administrador', 'admin'].includes(normalized)) return 'ADMIN_PRODUCTOR'
  if (['tecnico_agronomo', 'agronomo', 'agrónomo'].includes(normalized)) return 'TECNICO_AGRONOMO'
  if (['operario_campo', 'operario'].includes(normalized)) return 'OPERARIO_CAMPO'
  if (normalized === 'nodo_iot_system') return 'NODO_IOT_SYSTEM'
  return String(rawRole || 'OPERARIO_CAMPO').toUpperCase()
}

function mapApiUserToSessionUser(apiUser) {
  if (!apiUser || typeof apiUser !== 'object') return null
  return {
    id: String(apiUser.id ?? apiUser._id ?? ''),
    name: apiUser.nombre_completo ?? apiUser.nombre ?? apiUser.name ?? '',
    email: String(apiUser.correo ?? apiUser.email ?? '').trim().toLowerCase(),
    role: mapBackendRoleToSessionRole(apiUser.rol ?? apiUser.role),
    eppExpiresAt: apiUser.fecha_vencimiento_epp || null,
    active: apiUser.activo !== undefined ? Boolean(apiUser.activo) : apiUser.estado !== false,
    farms: Array.isArray(apiUser.predios_asignados)
      ? apiUser.predios_asignados.map(String)
      : Array.isArray(apiUser.farms)
        ? apiUser.farms.map(String)
        : []
  }
}

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref(null)
  const ready = ref(false)

  function persistSession(user, remember = true) {
    if (!user) {
      localStorage.removeItem(SESSION_KEY)
      sessionStorage.removeItem(SESSION_KEY)
      return
    }
    const payload = JSON.stringify({ userId: user.id, user })
    if (remember) {
      localStorage.setItem(SESSION_KEY, payload)
      sessionStorage.removeItem(SESSION_KEY)
    } else {
      sessionStorage.setItem(SESSION_KEY, payload)
      localStorage.removeItem(SESSION_KEY)
    }
  }

  function clearAllSessionState() {
    currentUser.value = null
    clearAuthToken()
    clearRefreshToken()
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
  }

  async function restore(forceVerify = false) {
    if (ready.value && !forceVerify) return currentUser.value

    const token = getAuthToken()
    if (!token) {
      clearAllSessionState()
      ready.value = true
      return null
    }

    const remember = Boolean(localStorage.getItem(SESSION_KEY) || localStorage.getItem('agrogestion.token.v1'))

    try {
      const profile = await apiGet('/auth/me')
      const mapped = mapApiUserToSessionUser(profile)
      if (!mapped || !mapped.active) {
        clearAllSessionState()
      } else {
        currentUser.value = mapped
        persistSession(mapped, remember)
      }
    } catch {
      clearAllSessionState()
    } finally {
      ready.value = true
    }

    return currentUser.value
  }

  async function login(identifier, password, remember = true) {
    const cleanIdentifier = String(identifier ?? '').trim()
    if (!cleanIdentifier || !password) {
      throw new Error('Ingresa tu correo y contraseña.')
    }

    const correo = normalizeLoginEmail(cleanIdentifier)
    const result = await apiPost(
      '/auth/login',
      { correo, contrasena: String(password) },
      { skipAuthRefresh: true }
    )

    const accessToken = result?.access_token || result?.token
    const refreshToken = result?.refresh_token || null
    const mappedUser = mapApiUserToSessionUser(result?.usuario)

    if (!accessToken || !mappedUser) {
      throw new Error('Respuesta de autenticación inválida del servidor.')
    }

    setAuthToken(accessToken, Boolean(remember))
    if (refreshToken) {
      setRefreshToken(refreshToken, Boolean(remember))
    }
    persistSession(mappedUser, Boolean(remember))
    currentUser.value = mappedUser
    ready.value = true
    return mappedUser
  }

  async function logout() {
    const refreshToken = getRefreshToken()
    try {
      if (refreshToken) {
        await apiPost('/auth/logout', { refresh_token: refreshToken }, { skipAuthRefresh: true })
      }
    } catch {
      // Limpiar siempre la sesión local aunque el servidor no responda
    } finally {
      clearAllSessionState()
      ready.value = true
    }
  }

  const isAuthenticated = computed(() => Boolean(currentUser.value))
  return { currentUser, ready, isAuthenticated, restore, login, logout }
})
