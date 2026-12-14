export const BOGOTA_TIMEZONE = 'America/Bogota'

/**
 * Formatea una fecha/hora UTC ISO-8601 en zona horaria America/Bogota (es-CO, 24h).
 */
export function formatDateTime(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: BOGOTA_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  })
    .format(date)
    .replace(',', '')
}

/**
 * Convierte un instante Date/ISO a fecha calendario YYYY-MM-DD en America/Bogota
 * (evita el bug de salto a +1 día después de las 19:00 hora Colombia con toISOString).
 */
export function formatLocalDateBogota(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date)

  const year = parts.find((p) => p.type === 'year')?.value
  const month = parts.find((p) => p.type === 'month')?.value
  const day = parts.find((p) => p.type === 'day')?.value
  return `${year}-${month}-${day}`
}

export function getTodayBogotaIso() {
  return formatLocalDateBogota(new Date())
}
