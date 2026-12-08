import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { initializeStorage, saveRecord } from '@/services/storage'
import { getActiveCarenciaForCycle } from '@/services/carencia'
import { useOfflineSyncStore } from '@/stores/offlineSync'
import { computeSha256Hex, fetchIcaBookData } from '@/services/icaBook.service'
import { buildCalendarEvents } from '@/features/calendar/calendarEvents'

describe('RF-26 Carencia ICA, RNF-05 OfflineSync, RNF-06 ICA SHA-256 y Calendario Semafórico', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    initializeStorage()
  })

  it('RF-26 bloquea cosecha en periodo de carencia vigente con mensaje didáctico exacto', () => {
    const blocked = getActiveCarenciaForCycle('cycle-2', '2026-11-27')
    expect(blocked).not.toBeNull()
    expect(blocked.message).toBe(
      'Aplicación de Mancozeb 80 WP el 20/11/2026 + 15 días de carencia = Cosecha habilitada a partir del 05/12/2026'
    )

    const unlocked = getActiveCarenciaForCycle('cycle-2', '2026-12-05')
    expect(unlocked).toBeNull()
  })

  it('RF-26 soporta aplicaciones en arreglo applications[] dentro de actividades', () => {
    saveRecord('activities', {
      id: 'act-app-test',
      kind: 'Labor',
      type: 'Fumigación',
      cycleId: 'cycle-1',
      date: '2026-11-22',
      responsible: 'María Torres',
      status: 'Completada',
      applications: [{ inputId: 'input-3', preharvestIntervalDays: 10 }]
    })

    const blocked = getActiveCarenciaForCycle('cycle-1', '2026-11-28')
    expect(blocked?.message).toBe(
      'Aplicación de Mancozeb 80 WP el 22/11/2026 + 10 días de carencia = Cosecha habilitada a partir del 02/12/2026'
    )
  })

  it('RNF-05 encola cambios cuando está en modo offline simulado y los sincroniza al reconectar', async () => {
    const store = useOfflineSyncStore()
    expect(store.effectiveOnline).toBe(true)
    expect(store.pendingCount).toBe(0)

    store.setSimulatedOffline(true)
    expect(store.effectiveOnline).toBe(false)

    saveRecord('crops', {
      name: 'Pimentón',
      variety: 'Nathalie',
      category: 'Hortaliza',
      stages: 'Siembra, Cosecha',
      inputs: []
    })

    // Releer desde localStorage / store
    const updatedStore = useOfflineSyncStore()
    expect(localStorage.getItem('agrogestion.offlineQueue.v1')).toContain('Pimentón')
    expect(updatedStore.pendingCount).toBeGreaterThanOrEqual(1)

    updatedStore.setSimulatedOffline(false)
    expect(updatedStore.effectiveOnline).toBe(true)

    const result = await updatedStore.syncQueue()
    expect(result.synced).toBeGreaterThanOrEqual(1)
    expect(updatedStore.pendingCount).toBe(0)
  })

  it('RNF-06 genera cadena SHA-256 válida y determinística desde localStorage', async () => {
    const data = await fetchIcaBookData()
    expect(data.records.length).toBeGreaterThan(0)
    expect(data.reportHash).toMatch(/^[a-f0-9]{64}$/)
    for (let i = 0; i < data.records.length; i++) {
      expect(data.records[i].hash_actual).toMatch(/^[a-f0-9]{64}$/)
      if (i > 0) {
        expect(data.records[i].hash_anterior).toBe(data.records[i - 1].hash_actual)
      }
    }
    const checkHash = await computeSha256Hex('SENAagro')
    expect(checkHash).toMatch(/^[a-f0-9]{64}$/)
  })

  it('Calendario Semafórico incluye predios, sectores (Hortalizas, Hongos, Apicultura) y periodos de carencia', () => {
    const events = buildCalendarEvents()
    const sectors = new Set(events.map((e) => e.sector))
    const farms = new Set(events.map((e) => e.farm?.name).filter(Boolean))

    expect(farms.has('El Robledal')).toBe(true)
    expect(farms.has('La Esperanza')).toBe(true)
    expect(sectors.has('Hortalizas')).toBe(true)
    expect(sectors.has('Hongos')).toBe(true)
    expect(sectors.has('Apicultura')).toBe(true)
    expect(events.some((e) => e.kind === 'carencia' && e.semaforo === 'yellow')).toBe(true)
  })
})
