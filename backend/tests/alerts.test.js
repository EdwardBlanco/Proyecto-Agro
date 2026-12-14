import { jest } from '@jest/globals';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const operarioId = '33333333-3333-4333-8333-333333333333';
const farmAId = '22222222-2222-4222-8222-222222222222';
const farmBId = '99999999-9999-4999-8999-999999999999';
const alertAId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const alertOtherFarmId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const usersById = {
  [adminId]: { id: adminId, nombre_completo: 'Admin Demo', correo: 'admin@senaagro.test', rol: 'admin_productor', activo: true },
  [operarioId]: { id: operarioId, nombre_completo: 'Operario Demo', correo: 'op@senaagro.test', rol: 'operario_campo', activo: true }
};

const sampleAlertA = {
  id: alertAId,
  predio_id: farmAId,
  unidad_id: null,
  tipo: 'carencia_proxima',
  severidad: 'critica',
  titulo: 'Carencia activa en Lote Norte',
  mensaje: 'Restan 2 días para liberación de carencia.',
  origen_tabla: 'aplicaciones_sanitarias',
  origen_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  leida: false,
  leida_en: null,
  creado_en: '2026-12-14T12:00:00.000Z',
  predio_nombre: 'Finca El Mirador Demo',
  unidad_nombre: null
};

const sampleAlertB = {
  ...sampleAlertA,
  id: alertOtherFarmId,
  predio_id: farmBId,
  predio_nombre: 'Predio Externo'
};

const mockAuthRepo = {
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(async (id) => usersById[id] || null),
  findUserFarmIds: jest.fn(async (id) => (id === operarioId ? [farmAId] : [farmAId, farmBId])),
  createSession: jest.fn(),
  findActiveSessionByHash: jest.fn(),
  revokeSessionByHash: jest.fn(),
  revokeAllUserSessions: jest.fn(),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

const mockAlertsRepo = {
  listAlerts: jest.fn(async ({ user, leida, severidad }) => {
    const visibleFarms = user.id === operarioId ? [farmAId] : [farmAId, farmBId];
    const dataset = [sampleAlertA, sampleAlertB].filter((item) => {
      if (!visibleFarms.includes(item.predio_id)) return false;
      if (leida !== undefined && item.leida !== leida) return false;
      if (severidad && item.severidad !== severidad) return false;
      return true;
    });
    return { items: dataset, total: dataset.length };
  }),
  findAlertById: jest.fn(async (id, user) => {
    if (id === alertAId) return sampleAlertA;
    if (id === alertOtherFarmId && user.id === adminId) return sampleAlertB;
    return null;
  }),
  markAlertAsRead: jest.fn(async (id, user) => {
    if (id === alertAId || (id === alertOtherFarmId && user.id === adminId)) {
      const base = id === alertAId ? sampleAlertA : sampleAlertB;
      return {
        ...base,
        leida: true,
        leida_en: '2026-12-14T15:30:00.000Z'
      };
    }
    return null;
  })
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

jest.unstable_mockModule('../src/repositories/alerts.repository.js', () => ({
  ...mockAlertsRepo,
  default: mockAlertsRepo
}));

const { generateAccessToken } = await import('../src/middlewares/validateJwt.js');
const { default: app } = await import('../src/app.js');

describe('Alerts API (/api/v1/alertas)', () => {
  const adminToken = generateAccessToken(usersById[adminId]);
  const operarioToken = generateAccessToken(usersById[operarioId]);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rechaza peticiones sin token con 401 AUTH_TOKEN_MISSING', async () => {
    const res = await request(app).get('/api/v1/alertas');

    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('AUTH_TOKEN_MISSING');
  });

  it('lista alertas filtradas por predios visibles, leida y severidad con sobre uniforme', async () => {
    const res = await request(app)
      .get('/api/v1/alertas?leida=false&severidad=critica')
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(alertAId);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(mockAlertsRepo.listAlerts).toHaveBeenCalledWith(
      expect.objectContaining({
        leida: false,
        severidad: 'critica',
        page: 1,
        limit: 20
      })
    );
  });

  it('rechaza filtro severidad inválido con 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .get('/api/v1/alertas?severidad=emergencia')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('marca una alerta como leída con timestamp UTC y registra auditoría', async () => {
    const res = await request(app)
      .patch(`/api/v1/alertas/${alertAId}/leer`)
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.leida).toBe(true);
    expect(res.body.data.leida_en).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
    expect(mockAuthRepo.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: operarioId,
        accion: 'ALERT_MARK_READ',
        entidad: 'alertas',
        entidadId: alertAId
      })
    );
  });

  it('retorna 404 ALERT_NOT_FOUND cuando se intenta leer una alerta de un predio no asignado', async () => {
    const res = await request(app)
      .patch(`/api/v1/alertas/${alertOtherFarmId}/leer`)
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('ALERT_NOT_FOUND');
    expect(mockAlertsRepo.markAlertAsRead).not.toHaveBeenCalled();
  });

  it('rechaza UUID inválido en /:id/leer con 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .patch('/api/v1/alertas/no-es-uuid/leer')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
