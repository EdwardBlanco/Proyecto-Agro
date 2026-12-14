import usersService from '../services/users.service.js';
import { sendSuccess, sendCreated } from '../shared/http/response.js';

export const createUser = async (req, res, next) => {
  try {
    const user = await usersService.createUser(req.body, req.user?.id || null, req.ip || null);
    return sendCreated(res, user);
  } catch (error) {
    return next(error);
  }
};

export const listUsers = async (req, res, next) => {
  try {
    const { items, meta } = await usersService.listUsers(req.query);
    return sendSuccess(res, items, meta, 200);
  } catch (error) {
    return next(error);
  }
};

export const getUserById = async (req, res, next) => {
  try {
    const user = await usersService.getUserById(req.params.id);
    return sendSuccess(res, user, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const updateUser = async (req, res, next) => {
  try {
    const user = await usersService.updateUser(req.params.id, req.body, req.user?.id || null, req.ip || null);
    return sendSuccess(res, user, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const changeUserStatus = async (req, res, next) => {
  try {
    const user = await usersService.changeUserStatus(
      req.params.id,
      req.body.activo,
      req.user?.id || null,
      req.ip || null
    );
    return sendSuccess(res, user, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { contrasena_actual, contrasena_nueva } = req.body;
    const result = await usersService.changePassword(
      userId,
      contrasena_actual,
      contrasena_nueva,
      req.ip || null
    );
    return sendSuccess(res, result, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  createUser,
  listUsers,
  getUserById,
  updateUser,
  changeUserStatus,
  changePassword
};
