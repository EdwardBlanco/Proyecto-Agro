import { Router } from 'express';
import { listAlerts, markAlertAsRead } from '../controllers/alerts.controller.js';
import { listAlertsQuerySchema } from '../validators/alerts.validator.js';
import { uuidParamSchema } from '../validators/common.validator.js';
import { validateJwt } from '../middlewares/validateJwt.js';
import { validateZod } from '../middlewares/validateZod.js';

const router = Router();

router.use(validateJwt);

router.get('/', validateZod({ query: listAlertsQuerySchema }), listAlerts);
router.patch('/:id/leer', validateZod({ params: uuidParamSchema }), markAlertAsRead);

export default router;
