import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mapBackendFarmToFrontend, mapFrontendFarmToBackend } from '@/services/mappers'
import { getRecord, initializeStorage } from '@/services/storage'

const mockState = vi.hoisted(() => ({
  rows: []
}))

vi.mock('@/services/supabase', () => {
  const buildChain = () => {
    let targetId = null
    let pendingInsert = null
    let pendingUpdate = null

    const chain = {
      select: () => chain,
      order: async () => ({ data: [...mockState.rows], error: null }),
      eq: (_col, val) => {
        targetId = val
        return chain
      },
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
            id: `uuid-predio-${mockState.rows.length + 1}`,
            creado_en: '2026-12-08T10:00:00Z',
            ...pendingInsert
          }
          mockState.rows.push(created)
          return { data: created, error: null }
        }
        const idx = mockState.rows.findIndex((r) => r.id === targetId)
        if (idx >= 0 && pendingUpdate) {
          mockState.rows[idx] = { ...mockState.rows[idx], ...pendingUpdate }
          return { data: mockState.rows[idx], error: null }
        }
        return { data: null, error: { message: 'Predio no encontrado' } }
      }
    }
    return chain
  }

  return {
    supabase: {
      from: () => buildChain()
    }
  }
})

import { changeFarmStatus, createFarm, fetchFarms, updateFarm } from '@/services/farms.service'

describe('farms.service y adaptadores Supabase', () => {
  beforeEach(() => {
    mockState.rows = []
    localStorage.clear()
    setActivePinia(createPinia())
    initializeStorage()
  })

  it('transforma bidireccionalmente predios entre formato frontend y backend', () => {
    const mapped = mapFrontendFarmToBackend({
      name: 'Finca El Mirador',
      municipality: 'San Gil',
      department: 'Santander',
      area: 4.5,
      status: 'Activo'
    })
    expect(mapped.nombre).toBe('Finca El Mirador')
    expect(mapped.area_m2).toBe(45000)
    expect(mapped.activo ?? true).toBe(true)

    const backToFront = mapBackendFarmToFrontend({
      id: 'uuid-predio-1',
      nombre: 'Finca El Mirador',
      municipio: 'San Gil',
      departamento: 'Santander',
      area_m2: 45000,
      activo: true
    })
    expect(backToFront.area).toBe(4.5)
    expect(backToFront.status).toBe('Activo')
  })

  it('crea, actualiza, desactiva y lista predios sincronizando storage local', async () => {
    const created = await createFarm({
      name: 'Predio Prueba',
      municipality: 'Barichara',
      department: 'Santander',
      totalAreaHa: 2
    })
    expect(created.id).toBe('uuid-predio-1')
    expect(getRecord('farms', created.id)?.name).toBe('Predio Prueba')

    const updated = await updateFarm(created.id, { name: 'Predio Actualizado', totalAreaHa: 3 })
    expect(updated.name).toBe('Predio Actualizado')

    await changeFarmStatus(created.id, false)
    expect(getRecord('farms', created.id)?.status).toBe('Inactivo')

    const list = await fetchFarms()
    expect(list.some((f) => f.id === created.id)).toBe(true)
  })
})
