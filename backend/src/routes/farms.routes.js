import { Router } from 'express';
import {
  createFarm,
  listFarms,
  getFarmById,
  updateFarm,
  changeFarmStatus,
  getTerritorialCatalog
} from '../controllers/farms.controller.js';
import {
  createFarmSchema,
  updateFarmSchema,
  changeFarmStatusSchema,
  listFarmsQuerySchema
} from '../validators/farms.validator.js';
import { uuidParamSchema } from '../validators/common.validator.js';
import { validateZod } from '../middlewares/validateZod.js';
import { validateJwt } from '../middlewares/validateJwt.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';

const router = Router();

router.use(validateJwt);

router.get('/catalogo-territorial', getTerritorialCatalog);
router.get('/', validateZod({ query: listFarmsQuerySchema }), listFarms);
router.get('/:id', validateZod({ params: uuidParamSchema }), getFarmById);

router.post(
  '/',
  authorizeRole('admin_productor'),
  validateZod({ body: createFarmSchema }),
  createFarm
);

router.patch(
  '/:id/estado',
  authorizeRole('admin_productor'),
  validateZod({ params: uuidParamSchema, body: changeFarmStatusSchema }),
  changeFarmStatus
);

router.patch(
  '/:id',
  authorizeRole('admin_productor'),
  validateZod({ params: uuidParamSchema, body: updateFarmSchema }),
  updateFarm
);

export default router;
