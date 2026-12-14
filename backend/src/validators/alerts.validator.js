import { z } from 'zod';

export const ALERT_SEVERITIES = ['info', 'advertencia', 'critica'];

export const listAlertsQuerySchema = z.object({
  leida: z
    .enum(['true', 'false'], {
      errorMap: () => ({ message: 'El filtro leida debe ser true o false.' })
    })
    .transform((v) => v === 'true')
    .optional(),
  severidad: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine((v) => ALERT_SEVERITIES.includes(v), {
      message: `Severidad inválida. Valores permitidos: ${ALERT_SEVERITIES.join(', ')}.`
    })
    .optional(),
  predio_id: z.string().uuid('El predio_id debe ser un UUID válido.').optional(),
  unidad_id: z.string().uuid('El unidad_id debe ser un UUID válido.').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export default {
  ALERT_SEVERITIES,
  listAlertsQuerySchema
};
