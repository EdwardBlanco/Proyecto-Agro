import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { getRecord, initializeStorage } from '@/services/storage'

const mockUsersState = vi.hoisted(() => ({
  rows: []
}))

vi.mock('@/services/supabase', () => {
  const buildChain = () => {
    let targetId = null
    let pendingInsert = null
    let pendingUpdate = null

    const chain = {
      select: () => chain,
      order: async () => ({ data: [...mockUsersState.rows], error: null }),
      eq: (_col, val) => {
        targetId = val
        return chain
      },
      delete: () => ({
        eq: async () => ({ error: null })
      }),
      insert: (payload) => {
        pendingInsert = Array.isArray(payload) ? payload[0] : payload
        return chain
      },
      update: (payload) => {
        pendingUpdate = payload
        return chain
      },
      single: async () => {
        if (pendingInsert) {
          const created = {
            id: `uuid-user-${mockUsersState.rows.length + 1}`,
            creado_en: '2026-12-08T10:00:00Z',
            ...pendingInsert
          }
          mockUsersState.rows.push(created)
          return { data: created, error: null }
        }
        const idx = mockUsersState.rows.findIndex((r) => r.id === targetId)
        if (idx >= 0 && pendingUpdate) {
          mockUsersState.rows[idx] = { ...mockUsersState.rows[idx], ...pendingUpdate }
          return { data: mockUsersState.rows[idx], error: null }
        }
        return { data: null, error: { message: 'Usuario no encontrado' } }
      }
    }
    return chain
  }

  return {
    supabase: {
      from: (table) => {
        if (table === 'usuarios_predios') {
          return {
            select: async () => ({ data: [], error: null }),
            delete: () => ({ eq: async () => ({ error: null }) }),
            insert: async () => ({ error: null })
          }
        }
        return buildChain()
      }
    }
  }
})

import { changeUserStatus, createUser, fetchUsers, updateUser } from '@/services/users.service'

describe('users.service con respaldo local y Supabase', () => {
  beforeEach(() => {
    mockUsersState.rows = []
    localStorage.clear()
    setActivePinia(createPinia())
    initializeStorage()
  })

  it('crea, actualiza, desactiva y lista usuarios sincronizando storage local', async () => {
    const created = await createUser({
      name: 'Laura Operaria',
      email: 'laura@senaagro.co',
      role: 'Operario',
      active: true
    })
    expect(created.id).toBe('uuid-user-1')
    expect(getRecord('users', created.id)?.name).toBe('Laura Operaria')

    const updated = await updateUser(created.id, { name: 'Laura Técnico', role: 'Técnico' })
    expect(updated.role).toBe('TÉCNICO')

    await changeUserStatus(created.id, false)
    expect(getRecord('users', created.id)?.active).toBe(false)

    const users = await fetchUsers()
    expect(Array.isArray(users)).toBe(true)
  })
})
