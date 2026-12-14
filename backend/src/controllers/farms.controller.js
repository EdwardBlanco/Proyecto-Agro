import farmsService from '../services/farms.service.js';
import { sendSuccess, sendCreated } from '../shared/http/response.js';

export const createFarm = async (req, res, next) => {
  try {
    const farm = await farmsService.createFarm(req.body, req.user, req.ip || null);
    return sendCreated(res, farm);
  } catch (error) {
    return next(error);
  }
};

export const listFarms = async (req, res, next) => {
  try {
    const { items, meta } = await farmsService.listFarms({
      user: req.user,
      ...req.query
    });
    return sendSuccess(res, items, meta, 200);
  } catch (error) {
    return next(error);
  }
};

export const getFarmById = async (req, res, next) => {
  try {
    const farm = await farmsService.getFarmById(req.params.id, req.user);
    return sendSuccess(res, farm, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const updateFarm = async (req, res, next) => {
  try {
    const farm = await farmsService.updateFarm(req.params.id, req.body, req.user, req.ip || null);
    return sendSuccess(res, farm, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const changeFarmStatus = async (req, res, next) => {
  try {
    const farm = await farmsService.changeFarmStatus(
      req.params.id,
      req.body.activo,
      req.user,
      req.ip || null
    );
    return sendSuccess(res, farm, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const getTerritorialCatalog = async (req, res, next) => {
  try {
    const catalog = await farmsService.getTerritorialCatalog();
    return sendSuccess(res, catalog, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  createFarm,
  listFarms,
  getFarmById,
  updateFarm,
  changeFarmStatus,
  getTerritorialCatalog
};
