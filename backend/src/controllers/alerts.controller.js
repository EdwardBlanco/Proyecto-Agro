import alertsService from '../services/alerts.service.js';
import { sendSuccess } from '../shared/http/response.js';

export const listAlerts = async (req, res, next) => {
  try {
    const { items, meta } = await alertsService.listAlerts({
      user: req.user,
      ...req.query
    });
    return sendSuccess(res, items, meta, 200);
  } catch (error) {
    return next(error);
  }
};

export const markAlertAsRead = async (req, res, next) => {
  try {
    const alert = await alertsService.markAlertAsRead(req.params.id, req.user, req.ip || null);
    return sendSuccess(res, alert, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  listAlerts,
  markAlertAsRead
};
