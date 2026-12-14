import authService from '../services/auth.service.js';
import { sendSuccess } from '../shared/http/response.js';

export const login = async (req, res, next) => {
  try {
    const { correo, contrasena } = req.body;
    const result = await authService.login({
      correo,
      contrasena,
      userAgent: req.get('user-agent') || null,
      ipOrigen: req.ip || null
    });
    return sendSuccess(res, result, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const { refresh_token } = req.body;
    const result = await authService.refresh({
      refreshToken: refresh_token,
      userAgent: req.get('user-agent') || null,
      ipOrigen: req.ip || null
    });
    return sendSuccess(res, result, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    const { refresh_token } = req.body || {};
    const userId = req.user?.id || null;
    const result = await authService.logout({
      refreshToken: refresh_token || null,
      userId,
      ipOrigen: req.ip || null
    });
    return sendSuccess(res, result, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const me = async (req, res, next) => {
  try {
    const user = req.user || req.usuario;
    const profile = await authService.getProfile(user.id);
    return sendSuccess(res, profile, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  login,
  refresh,
  logout,
  me
};
