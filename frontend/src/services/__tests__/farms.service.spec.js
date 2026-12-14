import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { API_BASE_URL, setAuthToken } from '@/services/api'
import { mapBackendFarmToFrontend, mapFrontendFarmToBackend } from '@/services/mappers'
import {
  changeFarmStatus,
  createFarm,
  fetchDepartmentsAndMunicipalities,
  fetchFarms,
  updateFarm
} from '@/services/farms.service'
import { useAuthStore } from '@/stores/auth'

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

describe('Servicio de Predios (farms.service.js — API v1 PostgreSQL)', () => {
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

  describe('Adaptadores bidireccionales (mappers.js)', () => {
    it('mapFrontendFarmToBackend convierte HA a m² y omite coordenadas vacías', () => {
      const payload = mapFrontendFarmToBackend({
        name: '  Finca Los Pinos  ',
        municipality: 'San Gil',
        department: 'Santander',
        area: 12.5,
        status: 'Activo'
      })

      expect(payload).toEqual({
        nombre: 'Finca Los Pinos',
        ubicacion: 'San Gil, Santander',
        area_m2: 125000,
        estado: true
      })
    })

    it('mapBackendFarmToFrontend convierte area_m2 a HA', () => {
      const mapped = mapBackendFarmToFrontend(
        {
          id: '22222222-2222-4222-8222-222222222222',
          nombre: 'El Mirador',
          ubicacion: 'San Gil, Santander',
          area_m2: 45000,
          estado: true
        },
        { syncStorage: false }
      )

      expect(mapped.area).toBe(4.5)
      expect(mapped.municipality).toBe('San Gil')
      expect(mapped.department).toBe('Santander')
    })
  })

  describe('Operaciones HTTP contra /api/v1/predios', () => {
    it('fetchFarms consulta GET /api/v1/predios y sincroniza auth.currentUser.farms', async () => {
      setAuthToken('jwt-admin-token', true)
      const auth = useAuthStore()
      auth.currentUser = { id: 'u-1', role: 'ADMIN_PRODUCTOR', farms: [] }

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              codigo_ica: 'ICA-68679-01',
              nombre: 'Finca El Mirador Demo',
              municipio: 'San Gil',
              departamento: 'Santander',
              area_total_m2: 45000,
              latitud: 6.555,
              longitud: -73.133,
              propietario_id: 'u-1',
              activo: true
            }
          ],
          meta: { page: 1, limit: 100, total: 1 }
        })
      )

      const farms = await fetchFarms()

      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE_URL}/predios?limit=100`)
      expect(farms).toHaveLength(1)
      expect(farms[0]).toMatchObject({
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Finca El Mirador Demo',
        municipality: 'San Gil',
        department: 'Santander',
        areaM2: 45000,
        totalAreaHa: 4.5,
        status: 'Activo'
      })
      expect(auth.currentUser.farms).toEqual(['22222222-2222-4222-8222-222222222222'])
    })

    it('createFarm envía POST /api/v1/predios con area_total_m2 en SI', async () => {
      setAuthToken('jwt-admin-token', true)

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        mockJsonResponse(
          {
            ok: true,
            data: {
              id: '33333333-3333-4333-8333-333333333333',
              codigo_ica: 'ICA-68679-02',
              nombre: 'Predio Nuevo Santander',
              municipio: 'San Gil',
              departamento: 'Santander',
              area_total_m2: 25000,
              activo: true
            }
          },
          201
        )
      )

      const created = await createFarm({
        code: 'ICA-68679-02',
        name: 'Predio Nuevo Santander',
        municipality: 'San Gil',
        department: 'Santander',
        totalAreaHa: 2.5
      })

      expect(fetchSpy.mock.calls[0][0]).toBe(`${API_BASE_URL}/predios`)
      expect(fetchSpy.mock.calls[0][1].method).toBe('POST')
      expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
        nombre: 'Predio Nuevo Santander',
        area_total_m2: 25000
      })
      expect(created.totalAreaHa).toBe(2.5)
    })

    it('updateFarm y changeFarmStatus envían PATCH /api/v1/predios/:id y /:id/estado', async () => {
      setAuthToken('jwt-admin-token', true)

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          mockJsonResponse({
            ok: true,
            data: {
              id: '22222222-2222-4222-8222-222222222222',
              nombre: 'Finca Editada',
              municipio: 'Socorro',
              departamento: 'Santander',
              area_total_m2: 60000,
              activo: true
            }
          })
        )
        .mockResolvedValueOnce(
          mockJsonResponse({
            ok: true,
            data: {
              id: '22222222-2222-4222-8222-222222222222',
              nombre: 'Finca Editada',
              municipio: 'Socorro',
              departamento: 'Santander',
              area_total_m2: 60000,
              activo: false
            }
          })
        )

      const updated = await updateFarm('22222222-2222-4222-8222-222222222222', {
        name: 'Finca Editada',
        totalAreaHa: 6
      })
      expect(updated.totalAreaHa).toBe(6)

      const deactivated = await changeFarmStatus('22222222-2222-4222-8222-222222222222', false)
      expect(fetchSpy.mock.calls[1][0]).toBe(`${API_BASE_URL}/predios/22222222-2222-4222-8222-222222222222/estado`)
      expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({ activo: false })
      expect(deactivated.status).toBe('Inactivo')
    })

    it('fetchDepartmentsAndMunicipalities consulta GET /api/v1/predios/catalogo-territorial', async () => {
      setAuthToken('jwt-admin-token', true)

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: {
            departamentos: [{ id: 1, codigo_dane: '68', nombre: 'Santander' }],
            municipios: [{ id: 1, departamento_id: 1, codigo_dane: '68679', nombre: 'San Gil', es_por_defecto: true }]
          }
        })
      )

      const catalog = await fetchDepartmentsAndMunicipalities()
      expect(catalog.departamentos).toHaveLength(1)
      expect(catalog.municipios[0].es_por_defecto).toBe(true)
    })
  })
})
