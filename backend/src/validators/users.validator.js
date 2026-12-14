import { z } from 'zod';

const USER_ROLES = ['admin_productor', 'tecnico_agronomo', 'operario_campo', 'nodo_iot_system'];

export const createUserSchema = z.object({
  nombre_completo: z.string().trim().min(2, 'El nombre completo es obligatorio.').max(150),
  correo: z.string().trim().email('Debe ingresar un correo electrónico válido.'),
  contrasena: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
  rol: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine((v) => USER_ROLES.includes(v), {
      message: `Rol inválido. Valores permitidos: ${USER_ROLES.join(', ')}.`
    }),
  telefono: z.string().trim().max(30).nullable().optional(),
  fecha_vencimiento_epp: z.string().trim().nullable().optional(),
  activo: z.boolean().optional().default(true),
  predios_asignados: z.array(z.string().uuid('ID de predio inválido.')).optional().default([])
});

export const updateUserSchema = z.object({
  nombre_completo: z.string().trim().min(2).max(150).optional(),
  correo: z.string().trim().email('Debe ingresar un correo electrónico válido.').optional(),
  rol: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine((v) => USER_ROLES.includes(v), {
      message: `Rol inválido. Valores permitidos: ${USER_ROLES.join(', ')}.`
    })
    .optional(),
  telefono: z.string().trim().max(30).nullable().optional(),
  fecha_vencimiento_epp: z.string().trim().nullable().optional(),
  activo: z.boolean().optional(),
  predios_asignados: z.array(z.string().uuid('ID de predio inválido.')).optional()
});

export const changeUserStatusSchema = z.object({
  activo: z.boolean({ required_error: 'El campo activo (booleano) es obligatorio.' })
});

export const changePasswordSchema = z.object({
  contrasena_actual: z.string().min(1, 'La contraseña actual es obligatoria.'),
  contrasena_nueva: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres.').max(128)
});

export const listUsersQuerySchema = z.object({
  rol: z.string().trim().optional(),
  activo: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export default {
  createUserSchema,
  updateUserSchema,
  changeUserStatusSchema,
  changePasswordSchema,
  listUsersQuerySchema
};
