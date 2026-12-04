/**
 * Constructor unificado de eventos del Calendario Semafórico (RF-11) y Agenda Agrícola.
 * Sincroniza ciclos, labores, incidencias, cosechas y periodos de carencia activos (RF-26) desde localStorage.
 */
import { getRecord, getRecords } from '@/services/storage'
import { buildCarenciaMessage, extractActivityCarenciaEntries, toIsoDateKey } from '@/services/carencia'

const SECTOR_NORMALIZATION = {
  hortaliza: 'Hortalizas',
  hortalizas: 'Hortalizas',
  hongo: 'Hongos',
  hongos: 'Hongos',
  orellanas: 'Hongos',
  apicultura: 'Apicultura',
  apiario: 'Apicultura',
  frutal: 'Frutal',
  frutales: 'Frutal',
  permanente: 'Permanente',
  permanentes: 'Permanente',
  cereal: 'Cereal'
}

export function normalizeSectorLabel(rawSector, crop = null) {
  const candidate = String(rawSector || crop?.sector || crop?.category || '').trim()
  if (!candidate) return 'General'
  const normalized = SECTOR_NORMALIZATION[candidate.toLocaleLowerCase('es-CO')]
  return normalized || candidate
}

export function isOperatorAssigned(activity, user) {
  if (!user || !['Operario', 'OPERARIO_CAMPO'].includes(user.role)) return true
  const identity = [user.id, user.name]
    .filter((value) => value !== undefined && value !== null && value !== '')
    .map((value) => String(value).trim())
  if (!identity.length) return false
  return identity.includes(String(activity.responsible ?? '').trim())
}

/**
 * Construye la lista completa de eventos semafóricos accesibles para el usuario actual.
 * Colores semafóricos RF-11:
 *  - green: Siembras / Ciclos / Labores culturales
 *  - yellow: Periodos de Carencia Activos (RF-26) / Labores en seguimiento
 *  - red: Incidencias fitosanitarias / Alertas / Cosechas inminentes o registradas
 */
export function buildCalendarEvents({ allowedFarmIds = null, currentUser = null } = {}) {
  const farms = getRecords('farms')
  const lots = getRecords('lots')
  const crops = getRecords('crops')
  const inputs = getRecords('inputs')
  const users = getRecords('users')

  const findById = (collection, id) => collection.find((item) => item.id === id) ?? getRecord(
    collection === farms ? 'farms'
      : collection === lots ? 'lots'
        : collection === crops ? 'crops'
          : 'users',
    id
  )

  const accessibleCycles = getRecords('cycles').filter(
    (cycle) => !allowedFarmIds || allowedFarmIds.includes(cycle.farmId)
  )

  const colorByCycleId = new Map([...accessibleCycles]
    .sort((left, right) => String(left.id).localeCompare(String(right.id)))
    .map((cycle, index) => [cycle.id, index % 5]))

  const cycleEvents = accessibleCycles
    .filter((cycle) => Boolean(toIsoDateKey(cycle.startDate)))
    .flatMap((cycle) => {
      const farm = findById(farms, cycle.farmId)
      const lot = findById(lots, cycle.lotId)
      const crop = findById(crops, cycle.cropId)
      const sector = normalizeSectorLabel(cycle.sector || lot?.sector, crop)
      const startKey = toIsoDateKey(cycle.startDate)
      const estimatedEndKey = toIsoDateKey(cycle.estimatedEndDate)
      const endKey = estimatedEndKey && estimatedEndKey >= startKey ? estimatedEndKey : startKey
      const [startYear, startMonth, startDay] = startKey.split('-').map(Number)
      const [endYear, endMonth, endDay] = endKey.split('-').map(Number)
      const cursor = new Date(startYear, startMonth - 1, startDay)
      const end = new Date(endYear, endMonth - 1, endDay)
      const events = []

      // El tope evita que una fecha accidentalmente lejana genere miles de eventos.
      for (let offset = 0; cursor <= end && offset < 3660; offset += 1) {
        const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`
        events.push({
          id: cycle.id,
          key: `cycle-${cycle.id}-${date}`,
          kind: 'cycle',
          cycleColorIndex: colorByCycleId.get(cycle.id) ?? 0,
          semaforo: 'green',
          semaforoLabel: 'Siembra / Ciclo',
          typeLabel: 'Ciclo productivo',
          title: cycle.name || crop?.name || 'Inicio de ciclo',
          date,
          crop,
          farm,
          lot,
          sector,
          cycle,
          record: cycle,
          status: cycle.status
        })
        cursor.setDate(cursor.getDate() + 1)
      }
      return events
    })

  const activities = getRecords('activities').filter((activity) => isOperatorAssigned(activity, currentUser))
  const activityEvents = []
  const carenciaEvents = []

  for (const activity of activities) {
    const cycle = accessibleCycles.find((item) => item.id === activity.cycleId)
    const activityDate = toIsoDateKey(activity.date)
    if (!cycle || !activityDate) continue

    const farm = findById(farms, cycle.farmId)
    const lot = findById(lots, cycle.lotId)
    const crop = findById(crops, cycle.cropId)
    const sector = normalizeSectorLabel(activity.sector || cycle.sector || lot?.sector, crop)
    const responsible = findById(users, activity.responsible)?.name ?? activity.responsible
    const isIncident = activity.kind === 'Incidencia'

    activityEvents.push({
      id: activity.id,
      key: `activity-${activity.id}`,
      kind: isIncident ? 'incident' : 'labor',
      semaforo: isIncident ? 'red' : activity.status === 'En seguimiento' ? 'yellow' : 'green',
      semaforoLabel: isIncident ? 'Incidencia / Alerta' : 'Labor agrícola',
      typeLabel: activity.kind || 'Labor',
      title: activity.type || activity.kind || 'Actividad agrícola',
      date: activityDate,
      crop,
      farm,
      lot,
      sector,
      cycle,
      responsible,
      record: activity,
      status: activity.status
    })

    // Periodos de carencia activos / programados (Amarillo RF-11 / RF-26)
    const carenciaEntries = extractActivityCarenciaEntries(activity, inputs)
    for (const entry of carenciaEntries) {
      const todayKey = toIsoDateKey(new Date())
      const isCurrentlyActive = todayKey >= entry.applicationDate && todayKey < entry.releaseDate
      carenciaEvents.push({
        id: `${activity.id}-carencia-${entry.inputId || entry.carenciaDays}`,
        key: `carencia-${activity.id}-${entry.inputId || entry.carenciaDays}`,
        kind: 'carencia',
        semaforo: 'yellow',
        semaforoLabel: isCurrentlyActive ? 'Carencia ICA activa' : 'Liberación de carencia',
        typeLabel: 'Periodo de carencia ICA',
        title: `Carencia: ${entry.inputName} (${entry.carenciaDays} d)`,
        description: buildCarenciaMessage(entry),
        date: entry.releaseDate,
        applicationDate: entry.applicationDate,
        releaseDate: entry.releaseDate,
        carenciaDays: entry.carenciaDays,
        crop,
        farm,
        lot,
        sector,
        cycle,
        responsible,
        record: {
          ...activity,
          carenciaSummary: buildCarenciaMessage(entry)
        },
        status: isCurrentlyActive ? 'En seguimiento' : 'Completada'
      })
    }
  }

  const harvestEvents = getRecords('harvests')
    .map((harvest) => {
      const cycle = accessibleCycles.find((item) => item.id === harvest.cycleId)
      const harvestDate = toIsoDateKey(harvest.date)
      if (!cycle || !harvestDate) return null
      const farm = findById(farms, cycle.farmId)
      const lot = findById(lots, cycle.lotId)
      const crop = findById(crops, cycle.cropId)
      const sector = normalizeSectorLabel(cycle.sector || lot?.sector, crop)
      return {
        id: harvest.id,
        key: `harvest-${harvest.id}`,
        kind: 'harvest',
        semaforo: 'red',
        semaforoLabel: 'Cosecha',
        typeLabel: 'Cosecha',
        title: `Cosecha ${crop?.name || cycle.name} (${harvest.quantity} ${harvest.unit})`,
        date: harvestDate,
        crop,
        farm,
        lot,
        sector,
        cycle,
        record: harvest,
        status: 'Completada'
      }
    })
    .filter(Boolean)

  return [...cycleEvents, ...activityEvents, ...carenciaEvents, ...harvestEvents]
    .sort((left, right) => left.date.localeCompare(right.date) || left.title.localeCompare(right.title, 'es'))
}
