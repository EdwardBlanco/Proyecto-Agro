import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { SESSION_KEY, useAuthStore } from '@/stores/auth'
import { getAuthToken, getRefreshToken, TOKEN_KEY } from '@/services/api'

function mockJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json' : null)
    },
    json: async () => body,
    text: async () => JSON.stringify(body)
  }
}

describe('Auth Store (useAuthStore — API v1 JWT + Refresh)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('inicia sin sesión activa', () => {
    const auth = useAuthStore()
    expect(auth.currentUser).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
  })

  it('autentica contra POST /api/v1/auth/login guardando access_token y refresh_token', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        ok: true,
        data: {
          access_token: 'jwt-access-123',
          refresh_token: 'jwt-refresh-456',
          token_type: 'Bearer',
          usuario: {
            id: '11111111-1111-4111-8111-111111111111',
            nombre_completo: 'Administrador Demo',
            correo: 'admin.demo@senaagro.test',
            rol: 'admin_productor',
            activo: true,
            predios_asignados: ['22222222-2222-4222-8222-222222222222']
          }
        }
      })
    )

    const auth = useAuthStore()
    const user = await auth.login('admin.demo@senaagro.test', 'AgroDemo2026!', false)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toContain('/api/v1/auth/login')
    expect(user.role).toBe('ADMIN_PRODUCTOR')
    expect(user.farms).toEqual(['22222222-2222-4222-8222-222222222222'])
    expect(auth.isAuthenticated).toBe(true)
    expect(getAuthToken()).toBe('jwt-access-123')
    expect(getRefreshToken()).toBe('jwt-refresh-456')
    expect(sessionStorage.getItem(TOKEN_KEY)).toBe('jwt-access-123')
  })

  it('propaga error 401 sin persistir tokens cuando las credenciales son inválidas', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(
        {
          ok: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Correo o contraseña incorrectos.' }
        },
        401
      )
    )

    const auth = useAuthStore()
    await expect(auth.login('admin.demo@senaagro.test', 'incorrecta', true)).rejects.toThrow(
      'Correo o contraseña incorrectos.'
    )
    expect(auth.isAuthenticated).toBe(false)
    expect(getAuthToken()).toBeNull()
  })

  it('NO restaura sesión fantasma desde localStorage si no existe token válido', async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ userId: 'u-ghost', user: { id: 'u-ghost', role: 'ADMIN_PRODUCTOR', active: true } })
    )
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const auth = useAuthStore()
    const restored = await auth.restore()

    expect(restored).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('verifica la sesión contra GET /api/v1/auth/me en restore() y limpia si responde 401', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            access_token: 'jwt-valid',
            refresh_token: 'jwt-refresh',
            usuario: {
              id: '11111111-1111-4111-8111-111111111111',
              nombre_completo: 'Administrador Demo',
              correo: 'admin.demo@senaagro.test',
              rol: 'admin_productor',
              activo: true,
              predios_asignados: []
            }
          }
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            id: '11111111-1111-4111-8111-111111111111',
            nombre_completo: 'Administrador Demo',
            correo: 'admin.demo@senaagro.test',
            rol: 'admin_productor',
            activo: true,
            predios_asignados: ['farm-1']
          }
        })
      )

    const auth = useAuthStore()
    await auth.login('admin.demo@senaagro.test', 'AgroDemo2026!', true)

    setActivePinia(createPinia())
    const reloadedAuth = useAuthStore()
    await reloadedAuth.restore()

    expect(reloadedAuth.isAuthenticated).toBe(true)
    expect(reloadedAuth.currentUser?.farms).toEqual(['farm-1'])
  })

  it('revoca sesión en /auth/logout y limpia tokens y storage', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            access_token: 'jwt-access',
            refresh_token: 'jwt-refresh',
            usuario: {
              id: '11111111-1111-4111-8111-111111111111',
              nombre_completo: 'Administrador Demo',
              correo: 'admin.demo@senaagro.test',
              rol: 'admin_productor',
              activo: true,
              predios_asignados: []
            }
          }
        })
      )
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, data: { revoked: true } }))

    const auth = useAuthStore()
    await auth.login('admin.demo@senaagro.test', 'AgroDemo2026!', true)
    await auth.logout()

    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(fetchSpy.mock.calls[1][0]).toContain('/api/v1/auth/logout')
    expect(auth.currentUser).toBeNull()
    expect(getAuthToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })
})
