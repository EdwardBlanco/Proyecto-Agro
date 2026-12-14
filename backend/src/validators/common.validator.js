import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('El identificador debe ser un UUID válido.')
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional()
});

export default {
  uuidParamSchema,
  paginationQuerySchema
};
