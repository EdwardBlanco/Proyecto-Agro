import { z } from 'zod';

export const createFarmSchema = z.object({
  codigo_ica: z.string().trim().max(80).nullable().optional(),
  nombre: z.string().trim().min(2, 'El nombre del predio es obligatorio.').max(150),
  departamento_id: z.coerce.number().int().positive().nullable().optional(),
  municipio_id: z.coerce.number().int().positive().nullable().optional(),
  departamento: z.string().trim().min(2).max(100).optional().default('Santander'),
  municipio: z.string().trim().min(2).max(100).optional().default('San Gil'),
  ubicacion: z.string().trim().max(250).nullable().optional(),
  altitud_msnm: z.coerce.number().min(0).max(6000).nullable().optional(),
  area_total_m2: z.coerce.number().min(0, 'El área en m² no puede ser negativa.').optional(),
  area_total_ha: z.coerce.number().min(0, 'El área en hectáreas no puede ser negativa.').optional(),
  latitud: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitud: z.coerce.number().min(-180).max(180).nullable().optional(),
  tarifa_kwh_cop: z.coerce.number().min(0).optional().default(0),
  tarifa_m3_agua_cop: z.coerce.number().min(0).optional().default(0),
  activo: z.boolean().optional().default(true)
});

export const updateFarmSchema = createFarmSchema.partial();

export const changeFarmStatusSchema = z.object({
  activo: z.boolean({ required_error: 'El campo activo (booleano) es obligatorio.' })
});

export const listFarmsQuerySchema = z.object({
  activo: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export default {
  createFarmSchema,
  updateFarmSchema,
  changeFarmStatusSchema,
  listFarmsQuerySchema
};
