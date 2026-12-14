import dashboardService from '../services/dashboard.service.js';
import { sendSuccess } from '../shared/http/response.js';

export const getSummary = async (req, res, next) => {
  try {
    const summary = await dashboardService.getDashboardSummary(req.user);
    return sendSuccess(res, summary, null, 200);
  } catch (error) {
    return next(error);
  }
};

export default {
  getSummary
};
