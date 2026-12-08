import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { initializeStorage } from '@/services/storage'

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }))
    },
    from: () => ({
      select: () => ({
        or: () => ({
          maybeSingle: async () => ({ data: null, error: null })
        }),
        eq: async () => ({ data: [], error: null })
      })
    })
  }
}))

import { SESSION_KEY, useAuthStore } from '@/stores/auth'

describe('Auth Store (useAuthStore)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
    initializeStorage()
  })

  it('inicia sin sesión activa y limpia sesión almacenada al ejecutar logout', async () => {
    const auth = useAuthStore()
    expect(auth.currentUser).toBeNull()

    auth.currentUser = {
      id: 'uuid-admin-1',
      name: 'Administrador Predio',
      email: 'admin@senaagro.co',
      role: 'ADMIN_PRODUCTOR',
      active: true,
      farms: []
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(auth.currentUser))
    expect(localStorage.getItem(SESSION_KEY)).toBeTruthy()

    await auth.logout()
    expect(auth.currentUser).toBeNull()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })
})
