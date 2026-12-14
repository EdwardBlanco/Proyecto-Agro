import dashboardRepository from '../repositories/dashboard.repository.js';

export async function getDashboardSummary(user) {
  const counts = await dashboardRepository.getDashboardCounts(user);
  return {
    rol: user.rol,
    ...counts,
    generado_en: new Date().toISOString()
  };
}

export default {
  getDashboardSummary
};
