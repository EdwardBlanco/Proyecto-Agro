import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { API_BASE_URL, setAuthToken } from '@/services/api'
import { initializeStorage } from '@/services/storage'
import { useAuthStore } from '@/stores/auth'
import {
  changeUserStatus,
  createUser,
  fetchUsers,
  updateUser
} from '@/services/users.service'
import { getResponsibleUsers, resetResponsibleUsersSync } from '@/services/mock/users'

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

describe('Servicio de Usuarios (users.service.js — API v1 PostgreSQL)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
    initializeStorage()
    resetResponsibleUsersSync()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('fetchUsers consulta GET /api/v1/usuarios y mapea roles oficiales en mayúsculas', async () => {
    setAuthToken('jwt-admin-token', true)

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        ok: true,
        data: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            nombre_completo: 'Administrador Demo',
            correo: 'admin.demo@senaagro.test',
            rol: 'admin_productor',
            activo: true,
            predios_asignados: ['farm-1']
          },
          {
            id: '33333333-3333-4333-8333-333333333333',
            nombre_completo: 'Operario Demo',
            correo: 'operario.demo@senaagro.test',
            rol: 'operario_campo',
            activo: false,
            predios_asignados: []
          }
        ],
        meta: { page: 1, limit: 100, total: 2 }
      })
    )

    const users = await fetchUsers()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE_URL}/usuarios?limit=100`)
    expect(users).toHaveLength(2)
    expect(users[0]).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Administrador Demo',
      role: 'ADMIN_PRODUCTOR',
      active: true,
      farms: ['farm-1']
    })
    expect(users[1].role).toBe('OPERARIO_CAMPO')
    expect(users[1].active).toBe(false)
  })

  it('createUser envía POST /api/v1/usuarios con contraseña y predios asignados', async () => {
    setAuthToken('jwt-admin-token', true)

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(
        {
          ok: true,
          data: {
            id: '44444444-4444-4444-8444-444444444444',
            nombre_completo: 'Técnico Nuevo Demo',
            correo: 'tecnico.nuevo@senaagro.test',
            rol: 'tecnico_agronomo',
            activo: true,
            predios_asignados: ['22222222-2222-4222-8222-222222222222']
          }
        },
        201
      )
    )

    const created = await createUser({
      name: 'Técnico Nuevo Demo',
      email: 'Tecnico.Nuevo@senaagro.test',
      password: 'PasswordSegura2026!',
      role: 'TECNICO_AGRONOMO',
      farms: ['22222222-2222-4222-8222-222222222222']
    })

    expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE_URL}/usuarios`)
    expect(fetchSpy.mock.calls[0][1].method).toBe('POST')
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
      nombre_completo: 'Técnico Nuevo Demo',
      correo: 'tecnico.nuevo@senaagro.test',
      contrasena: 'PasswordSegura2026!',
      rol: 'tecnico_agronomo'
    })
    expect(created.role).toBe('TECNICO_AGRONOMO')
  })

  it('updateUser y changeUserStatus envían PATCH /api/v1/usuarios/:id y /:id/estado', async () => {
    setAuthToken('jwt-admin-token', true)

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            id: '33333333-3333-4333-8333-333333333333',
            nombre_completo: 'Operario Editado',
            correo: 'operario.demo@senaagro.test',
            rol: 'operario_campo',
            activo: true,
            predios_asignados: ['farm-1']
          }
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            id: '33333333-3333-4333-8333-333333333333',
            nombre_completo: 'Operario Editado',
            correo: 'operario.demo@senaagro.test',
            rol: 'operario_campo',
            activo: false,
            predios_asignados: ['farm-1']
          }
        })
      )

    const updated = await updateUser('33333333-3333-4333-8333-333333333333', { name: 'Operario Editado' })
    expect(updated.name).toBe('Operario Editado')

    const deactivated = await changeUserStatus('33333333-3333-4333-8333-333333333333', false)
    expect(fetchSpy.mock.calls[1][0]).toBe(`${API_BASE_URL}/usuarios/33333333-3333-4333-8333-333333333333/estado`)
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({ activo: false })
    expect(deactivated.active).toBe(false)
  })

  it('getResponsibleUsers sincroniza con el backend solo para ADMIN_PRODUCTOR', async () => {
    setAuthToken('jwt-admin-token', true)
    useAuthStore().currentUser = { role: 'ADMIN_PRODUCTOR' }

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        ok: true,
        data: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            nombre_completo: 'Administrador Demo',
            correo: 'admin.demo@senaagro.test',
            rol: 'admin_productor',
            activo: true
          }
        ]
      })
    )

    getResponsibleUsers()
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    await vi.waitFor(() => {
      expect(getResponsibleUsers()).toEqual([
        { label: 'Administrador Demo', value: '11111111-1111-4111-8111-111111111111' }
      ])
    })
  })

  it('getResponsibleUsers no consulta /usuarios para OPERARIO_CAMPO', () => {
    setAuthToken('jwt-op-token', true)
    useAuthStore().currentUser = { role: 'OPERARIO_CAMPO' }
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    getResponsibleUsers()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
