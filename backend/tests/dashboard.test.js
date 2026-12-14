import { jest } from '@jest/globals';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const adminUser = {
  id: adminId,
  nombre_completo: 'Admin Demo',
  correo: 'admin@senaagro.test',
  rol: 'admin_productor',
  activo: true
};

const mockAuthRepo = {
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(async (id) => (id === adminId ? adminUser : null)),
  findUserFarmIds: jest.fn(async () => []),
  createSession: jest.fn(),
  findActiveSessionByHash: jest.fn(),
  revokeSessionByHash: jest.fn(),
  revokeAllUserSessions: jest.fn(),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

const mockDashboardRepo = {
  getDashboardCounts: jest.fn(async () => ({
    predios: { total_predios: 2, predios_activos: 2, area_total_m2: '77000.00' },
    unidades: { total_unidades: 4 },
    alertas: { alertas_no_leidas: 1 },
    usuarios: { total_usuarios: 3, usuarios_activos: 3 }
  }))
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

jest.unstable_mockModule('../src/repositories/dashboard.repository.js', () => ({
  ...mockDashboardRepo,
  default: mockDashboardRepo
}));

const { generateAccessToken } = await import('../src/middlewares/validateJwt.js');
const { default: app } = await import('../src/app.js');

describe('Dashboard API (/api/v1/dashboard/resumen)', () => {
  it('retorna resumen estructurado con sobre uniforme para usuario autenticado', async () => {
    const token = generateAccessToken(adminUser);

    const res = await request(app)
      .get('/api/v1/dashboard/resumen')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.rol).toBe('admin_productor');
    expect(res.body.data.predios.total_predios).toBe(2);
    expect(res.body.data.unidades.total_unidades).toBe(4);
  });
});
