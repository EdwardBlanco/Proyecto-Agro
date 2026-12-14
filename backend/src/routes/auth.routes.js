import { Router } from 'express';
import { login, refresh, logout, me } from '../controllers/auth.controller.js';
import { loginSchema, refreshSchema, logoutSchema } from '../validators/auth.validator.js';
import { validateZod } from '../middlewares/validateZod.js';
import { validateJwt } from '../middlewares/validateJwt.js';

const router = Router();

router.post('/login', validateZod({ body: loginSchema }), login);
router.post('/refresh', validateZod({ body: refreshSchema }), refresh);
router.post('/logout', validateZod({ body: logoutSchema }), logout);
router.get('/me', validateJwt, me);

export default router;
