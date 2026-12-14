import { Router } from 'express';
import {
  listUnits,
  getUnitById,
  createUnit,
  updateUnit
} from '../controllers/units.controller.js';
import {
  createUnitSchema,
  updateUnitSchema,
  listUnitsQuerySchema
} from '../validators/units.validator.js';
import { uuidParamSchema } from '../validators/common.validator.js';
import { validateJwt } from '../middlewares/validateJwt.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { validateZod } from '../middlewares/validateZod.js';

const router = Router();

router.use(validateJwt);

router.get('/', validateZod({ query: listUnitsQuerySchema }), listUnits);
router.get('/:id', validateZod({ params: uuidParamSchema }), getUnitById);

router.post(
  '/',
  authorizeRole('admin_productor', 'tecnico_agronomo'),
  validateZod({ body: createUnitSchema }),
  createUnit
);

router.patch(
  '/:id',
  authorizeRole('admin_productor', 'tecnico_agronomo'),
  validateZod({ params: uuidParamSchema, body: updateUnitSchema }),
  updateUnit
);

export default router;
