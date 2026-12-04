/**
 * Validación sanitaria RF-26 (Periodo de Carencia ICA) y cálculo de fechas de liberación.
 * Opera sobre registros locales de ciclos, actividades, aplicaciones e insumos.
 */
import { getRecord, getRecords } from '@/services/storage'

export function toIsoDateKey(value) {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? '').trim())
  return match ? match[1] : ''
}

export function addDaysToIsoDate(isoDate, days) {
  const key = toIsoDateKey(isoDate)
  const numericDays = Number(days)
  if (!key || !Number.isFinite(numericDays)) return ''
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + Math.trunc(numericDays))
  return date.toISOString().slice(0, 10)
}

export function formatCarenciaDate(value) {
  const key = toIsoDateKey(value)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value ?? '')
}

export function buildCarenciaMessage({ inputName, applicationDate, carenciaDays, releaseDate }) {
  const appLabel = formatCarenciaDate(applicationDate)
  const releaseLabel = formatCarenciaDate(releaseDate)
  return `Aplicación de ${inputName} el ${appLabel} + ${carenciaDays} días de carencia = Cosecha habilitada a partir del ${releaseLabel}`
}

/**
 * Extrae las aplicaciones con días de carencia > 0 asociadas a una actividad.
 */
export function extractActivityCarenciaEntries(activity, inputsList = getRecords('inputs')) {
  if (!activity || !toIsoDateKey(activity.date)) return []
  const applicationDate = toIsoDateKey(activity.date)
  const entries = []

  const resolveInput = (id) => inputsList.find((item) => item.id === id) ?? getRecord('inputs', id)

  if (Array.isArray(activity.applications) && activity.applications.length > 0) {
    for (const app of activity.applications) {
      const input = app.inputId ? resolveInput(app.inputId) : null
      const days = Number(app.preharvestIntervalDays ?? input?.preharvestIntervalDays ?? 0)
      if (Number.isFinite(days) && days > 0) {
        const releaseDate = addDaysToIsoDate(applicationDate, days)
        entries.push({
          activityId: activity.id,
          cycleId: activity.cycleId,
          inputId: app.inputId || '',
          inputName: input?.name || app.inputName || activity.type || 'Insumo sanitario',
          applicationDate,
          carenciaDays: Math.trunc(days),
          releaseDate
        })
      }
    }
  }

  if (entries.length === 0 && (activity.inputId || Number(activity.preharvestIntervalDays) > 0)) {
    const input = activity.inputId ? resolveInput(activity.inputId) : null
    const days = Number(activity.preharvestIntervalDays ?? input?.preharvestIntervalDays ?? 0)
    if (Number.isFinite(days) && days > 0) {
      const releaseDate = addDaysToIsoDate(applicationDate, days)
      entries.push({
        activityId: activity.id,
        cycleId: activity.cycleId,
        inputId: activity.inputId || '',
        inputName: input?.name || activity.inputName || activity.type || 'Insumo sanitario',
        applicationDate,
        carenciaDays: Math.trunc(days),
        releaseDate
      })
    }
  }

  if (entries.length === 0 && Array.isArray(activity.inputIds) && activity.inputIds.length > 0) {
    for (const inputId of activity.inputIds) {
      const input = resolveInput(inputId)
      const days = Number(activity.preharvestIntervalDays ?? input?.preharvestIntervalDays ?? 0)
      if (Number.isFinite(days) && days > 0) {
        const releaseDate = addDaysToIsoDate(applicationDate, days)
        entries.push({
          activityId: activity.id,
          cycleId: activity.cycleId,
          inputId,
          inputName: input?.name || activity.type || 'Insumo sanitario',
          applicationDate,
          carenciaDays: Math.trunc(days),
          releaseDate
        })
      }
    }
  }

  return entries
}

/**
 * Verifica si existe un periodo de carencia ICA vigente (RF-26) para un ciclo/lote en una fecha dada.
 * Retorna null si la cosecha está habilitada, o el detalle completo con el mensaje didáctico si está bloqueada.
 */
export function getActiveCarenciaForCycle(cycleId, targetDate = toIsoDateKey(new Date())) {
  if (!cycleId) return null
  const cycle = getRecord('cycles', cycleId)
  if (!cycle) return null

  const checkDate = toIsoDateKey(targetDate) || toIsoDateKey(new Date())
  const cycles = getRecords('cycles')
  const lotCycleIds = new Set(
    cycles
      .filter((item) => item.id === cycleId || (cycle.lotId && item.lotId === cycle.lotId))
      .map((item) => item.id)
  )

  const inputsList = getRecords('inputs')
  const activities = getRecords('activities').filter((act) => lotCycleIds.has(act.cycleId))
  const candidates = []

  for (const activity of activities) {
    for (const entry of extractActivityCarenciaEntries(activity, inputsList)) {
      if (entry.releaseDate && checkDate >= entry.applicationDate && checkDate < entry.releaseDate) {
        candidates.push(entry)
      }
    }
  }

  if (cycle.fecha_liberacion_carencia) {
    const releaseKey = toIsoDateKey(cycle.fecha_liberacion_carencia)
    if (releaseKey && checkDate < releaseKey) {
      const fallbackDays = Number(cycle.carenciaDays ?? 1)
      const fallbackDate = addDaysToIsoDate(releaseKey, -fallbackDays) || toIsoDateKey(cycle.startDate) || checkDate
      candidates.push({
        activityId: `cycle-${cycle.id}`,
        cycleId: cycle.id,
        inputId: '',
        inputName: cycle.lastCarenciaInputName || 'Insumo sanitario',
        applicationDate: fallbackDate,
        carenciaDays: fallbackDays,
        releaseDate: releaseKey
      })
    }
  }

  if (candidates.length === 0) return null

  // Toma la última aplicación / fecha de liberación más restrictiva
  candidates.sort((a, b) =>
    b.releaseDate.localeCompare(a.releaseDate) || b.applicationDate.localeCompare(a.applicationDate)
  )
  const blocking = candidates[0]

  return {
    ...blocking,
    applicationDateLabel: formatCarenciaDate(blocking.applicationDate),
    releaseDateLabel: formatCarenciaDate(blocking.releaseDate),
    message: buildCarenciaMessage(blocking)
  }
}
