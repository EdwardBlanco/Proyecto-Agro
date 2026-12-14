import { Router } from 'express';
import {
  createUser,
  listUsers,
  getUserById,
  updateUser,
  changeUserStatus,
  changePassword
} from '../controllers/users.controller.js';
import {
  createUserSchema,
  updateUserSchema,
  changeUserStatusSchema,
  changePasswordSchema,
  listUsersQuerySchema
} from '../validators/users.validator.js';
import { uuidParamSchema } from '../validators/common.validator.js';
import { validateZod } from '../middlewares/validateZod.js';
import { validateJwt } from '../middlewares/validateJwt.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';

const router = Router();

router.use(validateJwt);

router.patch('/me/contrasena', validateZod({ body: changePasswordSchema }), changePassword);

router.get(
  '/',
  authorizeRole('admin_productor'),
  validateZod({ query: listUsersQuerySchema }),
  listUsers
);

router.post(
  '/',
  authorizeRole('admin_productor'),
  validateZod({ body: createUserSchema }),
  createUser
);

router.get(
  '/:id',
  authorizeRole('admin_productor'),
  validateZod({ params: uuidParamSchema }),
  getUserById
);

router.patch(
  '/:id/estado',
  authorizeRole('admin_productor'),
  validateZod({ params: uuidParamSchema, body: changeUserStatusSchema }),
  changeUserStatus
);

router.patch(
  '/:id',
  authorizeRole('admin_productor'),
  validateZod({ params: uuidParamSchema, body: updateUserSchema }),
  updateUser
);

export default router;
