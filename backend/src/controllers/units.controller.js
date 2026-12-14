import unitsService from '../services/units.service.js';
import { sendSuccess, sendCreated } from '../shared/http/response.js';

export const listUnits = async (req, res, next) => {
  try {
    const { items, meta } = await unitsService.listUnits({
      user: req.user,
      ...req.query
    });
    return sendSuccess(res, items, meta, 200);
  } catch (error) {
    return next(error);
  }
};

export const getUnitById = async (req, res, next) => {
  try {
    const unit = await unitsService.getUnitById(req.params.id, req.user);
    return sendSuccess(res, unit, null, 200);
  } catch (error) {
    return next(error);
  }
};

export const createUnit = async (req, res, next) => {
  try {
    const unit = await unitsService.createUnit(req.body, req.user, req.ip || null);
    return sendCreated(res, unit);
  } catch (error) {
    return next(error);
  }
};

export const updateUnit = async (req, res, next) => {
  try {
    const unit = await unitsService.updateUnit(req.params.id, req.body, req.user, req.ip || null);
    return sendSuccess(res, unit, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  listUnits,
  getUnitById,
  createUnit,
  updateUnit
};
