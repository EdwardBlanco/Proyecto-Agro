import { z } from 'zod';

export const EXPLOITATION_TYPES = ['hortalizas', 'hongos', 'apicultura', 'perennes'];
export const UNIT_STATUSES = ['activa', 'en_carencia', 'inactiva'];

const exploitationTypeSchema = z
  .string({ required_error: 'El tipo de explotación es obligatorio.' })
  .trim()
  .transform((v) => v.toLowerCase())
  .refine((v) => EXPLOITATION_TYPES.includes(v), {
    message: `Tipo de explotación inválido. Valores permitidos: ${EXPLOITATION_TYPES.join(', ')}.`
  });

const unitStatusSchema = z
  .string()
  .trim()
  .transform((v) => v.toLowerCase())
  .refine((v) => UNIT_STATUSES.includes(v), {
    message: `Estado inválido. Valores permitidos: ${UNIT_STATUSES.join(', ')}.`
  });

export const createUnitSchema = z.object({
  predio_id: z.string({ required_error: 'El predio_id es obligatorio.' }).uuid('El predio_id debe ser un UUID válido.'),
  codigo: z.string({ required_error: 'El código de la unidad es obligatorio.' }).trim().min(1, 'El código de la unidad es obligatorio.').max(60),
  nombre: z.string({ required_error: 'El nombre de la unidad es obligatorio.' }).trim().min(2, 'El nombre de la unidad es obligatorio.').max(150),
  tipo_explotacion: exploitationTypeSchema,
  area_m2: z.coerce.number().min(0, 'El área en m² no puede ser negativa.').optional(),
  area_ha: z.coerce.number().min(0, 'El área en hectáreas no puede ser negativa.').optional(),
  capacidad_valor: z.coerce.number().min(0, 'La capacidad no puede ser negativa.').nullable().optional(),
  unidad_medida: z.string().trim().min(1, 'La unidad de medida no puede estar vacía.').max(30).optional().default('m2'),
  estado: unitStatusSchema.optional().default('activa')
});

export const updateUnitSchema = z.object({
  codigo: z.string().trim().min(1, 'El código de la unidad es obligatorio.').max(60).optional(),
  nombre: z.string().trim().min(2, 'El nombre de la unidad es obligatorio.').max(150).optional(),
  tipo_explotacion: exploitationTypeSchema.optional(),
  area_m2: z.coerce.number().min(0, 'El área en m² no puede ser negativa.').optional(),
  area_ha: z.coerce.number().min(0, 'El área en hectáreas no puede ser negativa.').optional(),
  capacidad_valor: z.coerce.number().min(0, 'La capacidad no puede ser negativa.').nullable().optional(),
  unidad_medida: z.string().trim().min(1, 'La unidad de medida no puede estar vacía.').max(30).optional(),
  estado: unitStatusSchema.optional()
});

export const listUnitsQuerySchema = z.object({
  predio_id: z.string().uuid('El predio_id debe ser un UUID válido.').optional(),
  tipo_explotacion: exploitationTypeSchema.optional(),
  estado: unitStatusSchema.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export default {
  EXPLOITATION_TYPES,
  UNIT_STATUSES,
  createUnitSchema,
  updateUnitSchema,
  listUnitsQuerySchema
};
