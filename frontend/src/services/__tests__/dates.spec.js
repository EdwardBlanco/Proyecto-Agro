import { describe, expect, it } from 'vitest'
import { formatDateTime, formatLocalDateBogota } from '@/services/dates'

describe('Utilidades de fechas UTC -> America/Bogota (dates.js)', () => {
  it('mantiene la fecha calendario de Colombia después de las 19:00 COT (evita salto UTC a +1 día)', () => {
    // 2026-12-08T21:30:00-05:00 equivale a 2026-12-09T02:30:00Z en UTC
    const utcAfter7pmBogota = '2026-12-09T02:30:00.000Z'
    expect(formatLocalDateBogota(utcAfter7pmBogota)).toBe('2026-12-08')
  })

  it('formatea fecha y hora en es-CO 24h en zona horaria America/Bogota', () => {
    const formatted = formatDateTime('2026-12-09T02:30:15.000Z')
    expect(formatted).toContain('08/12/2026')
    expect(formatted).toContain('21:30:15')
  })

  it('retorna guion largo ante fechas inválidas', () => {
    expect(formatDateTime('fecha-invalida')).toBe('—')
    expect(formatLocalDateBogota('fecha-invalida')).toBe('')
  })
})
