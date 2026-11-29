import { beforeEach, describe, expect, it } from 'vitest'
import { consumeSanitizationNotice, getRecords, initializeStorage, sanitizeDataPayload, saveRecord } from '@/services/storage'
import { hasConsecutiveSpaces, validateConfiguredFields } from '@/features/records/validation'

describe('Validaciones estrictas y saneamiento de datos en localStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    initializeStorage()
  })

  it('rechaza dobles espacios consecutivos en campos de texto', () => {
    expect(hasConsecutiveSpaces('Finca  El Robledal')).toBe(true)
    expect(hasConsecutiveSpaces('Finca El Robledal')).toBe(false)

    expect(() =>
      validateConfiguredFields(
        [{ key: 'name', label: 'Nombre del cultivo', required: true }],
        { name: 'Tomate  Chonto' }
      )
    ).toThrow('Nombre del cultivo no puede contener dobles espacios consecutivos.')
  })

  it('rechaza campos obligatorios vacíos o con solo espacios', () => {
    expect(() =>
      validateConfiguredFields(
        [{ key: 'variety', label: 'Variedad', required: true }],
        { variety: '   ' }
      )
    ).toThrow('Variedad es obligatorio.')
  })

  it('rechaza cantidades o áreas menores o iguales al mínimo permitido', () => {
    expect(() =>
      validateConfiguredFields(
        [{ key: 'area', label: 'Área', type: 'number', required: true, min: 0.01 }],
        { area: 0 }
      )
    ).toThrow('Área no puede ser menor que 0.01.')
  })

  it('recupera la aplicación ante JSON corrupto en localStorage sin lanzar excepción', () => {
    localStorage.setItem('agrogestion.data.v1', '{json_corrupto:::')
    const farms = getRecords('farms')
    expect(farms.length).toBeGreaterThan(0)
    expect(consumeSanitizationNotice()).toContain('Se detectaron datos locales dañados')
  })

  it('sanea registros corruptos (NaN, "undefined", fechas inválidas, referencias rotas) preservando registros válidos', () => {
    const { data, repaired } = sanitizeDataPayload({
      users: [{ id: 'u1', name: 'Ana  López', email: 'ana@demo.co', role: 'Admin', active: true }],
      farms: [
        { id: 'f1', name: 'Predio  Válido', municipality: 'undefined', department: 'Santander', area: 'NaN', owner: 'u1', status: 'Activo' },
        { id: 'f2', name: 'null', municipality: 'Socorro', department: 'Santander', area: 10, owner: 'u1', status: 'Activo' }
      ],
      lots: [
        { id: 'l1', name: 'Lote Válido', farmId: 'f1', area: 5, soilType: 'Franco', status: 'Activo' },
        { id: 'l-orphan', name: 'Lote Huérfano', farmId: 'farm-inexistente', area: 3, soilType: 'Franco', status: 'Activo' }
      ],
      crops: [{ id: 'c1', name: 'Tomate', variety: 'Chonto', category: 'Hortaliza', stages: 'Siembra', inputs: ['inexistente'] }],
      inputs: [{ id: 'i1', name: 'Compost', category: 'Fertilizante', unit: 'kg', stock: -5, crops: ['c1'] }],
      cycles: [
        { id: 'cy1', name: 'Ciclo OK', farmId: 'f1', lotId: 'l1', cropId: 'c1', startDate: '2025-02-29', area: 2, status: 'En curso' },
        { id: 'cy-bad', name: 'Ciclo Roto', farmId: 'f1', lotId: 'l-orphan', cropId: 'c1', startDate: '2026-10-01', area: 2, status: 'En curso' }
      ],
      activities: [
        { id: 'a1', kind: 'Labor', type: 'Riego', cycleId: 'cy1', date: '2026-11-10', responsible: 'Ana López', description: 'Riego', status: 'Completada' },
        { id: 'a-orphan', kind: 'Labor', type: 'Riego', cycleId: 'cy-bad', date: '2026-11-10', responsible: 'Ana López', description: 'Riego', status: 'Completada' }
      ],
      nurseries: [],
      harvests: [],
      telemetry: [],
      notifications: []
    })

    expect(repaired).toBe(true)
    expect(data.farms).toHaveLength(1)
    expect(data.farms[0].name).toBe('Predio Válido')
    expect(data.farms[0].municipality).toBe('Sin municipio')
    expect(data.farms[0].area).toBe(1)
    expect(data.lots.map((l) => l.id)).toEqual(['l1'])
    expect(data.cycles.map((c) => c.id)).toEqual(['cy1'])
    expect(data.cycles[0].startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(data.activities.map((a) => a.id)).toEqual(['a1'])
    expect(data.inputs[0].stock).toBe(0)
    expect(data.crops[0].inputs).toEqual([])
  })

  it('saveRecord limpia espacios extremos y dobles espacios al guardar', () => {
    const saved = saveRecord('crops', {
      name: '  Fresa  Albión  ',
      variety: '  Albión ',
      category: 'Frutal',
      stages: 'Siembra, Cosecha',
      inputs: []
    })
    expect(saved.name).toBe('Fresa Albión')
    expect(saved.variety).toBe('Albión')
  })
})
