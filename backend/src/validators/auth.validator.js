import { z } from 'zod';

export const loginSchema = z.object({
  correo: z
    .string({ required_error: 'El correo electrónico es obligatorio.' })
    .trim()
    .email('Debe ingresar un correo electrónico válido.'),
  contrasena: z
    .string({ required_error: 'La contraseña es obligatoria.' })
    .min(1, 'La contraseña es obligatoria.')
});

export const refreshSchema = z.object({
  refresh_token: z
    .string({ required_error: 'El token de refresco es obligatorio.' })
    .min(10, 'El token de refresco es inválido.')
});

export const logoutSchema = z.object({
  refresh_token: z.string().min(10).optional()
});

export default {
  loginSchema,
  refreshSchema,
  logoutSchema
};
