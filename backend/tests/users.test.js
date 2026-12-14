import { jest } from '@jest/globals';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const operarioId = '33333333-3333-4333-8333-333333333333';
const newUserId = '44444444-4444-4444-8444-444444444444';
const farmId = '22222222-2222-4222-8222-222222222222';

const usersById = {
  [adminId]: {
    id: adminId,
    nombre_completo: 'Admin Demo',
    correo: 'admin.demo@senaagro.test',
    password_hash: 'hash',
    rol: 'admin_productor',
    activo: true
  },
  [operarioId]: {
    id: operarioId,
    nombre_completo: 'Operario Demo',
    correo: 'operario.demo@senaagro.test',
    password_hash: 'hash',
    rol: 'operario_campo',
    activo: true
  }
};

const mockAuthRepo = {
  findUserByEmail: jest.fn(async () => null),
  findUserById: jest.fn(async (id) => usersById[id] || null),
  findUserFarmIds: jest.fn(async () => [farmId]),
  createSession: jest.fn(),
  findActiveSessionByHash: jest.fn(),
  revokeSessionByHash: jest.fn(),
  revokeAllUserSessions: jest.fn(),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

const mockUsersRepo = {
  listUsers: jest.fn(async () => ({ items: [usersById[adminId], usersById[operarioId]], total: 2 })),
  findUserByIdWithFarms: jest.fn(async (id) => (usersById[id] ? { ...usersById[id], predios_asignados: [farmId] } : null)),
  createUserWithFarms: jest.fn(async (payload) => ({
    id: newUserId,
    nombre_completo: payload.nombreCompleto,
    correo: payload.correo,
    rol: payload.rol,
    activo: payload.activo,
    predios_asignados: payload.prediosAsignados
  })),
  updateUserWithFarms: jest.fn(async (id, fields, predios) => ({
    ...usersById[id],
    ...fields,
    predios_asignados: predios || [farmId]
  }))
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

jest.unstable_mockModule('../src/repositories/users.repository.js', () => ({
  ...mockUsersRepo,
  default: mockUsersRepo
}));

const { generateAccessToken } = await import('../src/middlewares/validateJwt.js');
const { default: app } = await import('../src/app.js');

describe('Users API (/api/v1/usuarios)', () => {
  const adminToken = generateAccessToken(usersById[adminId]);
  const operarioToken = generateAccessToken(usersById[operarioId]);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('bloquea con 403 a operario_campo al listar o crear usuarios', async () => {
    const res = await request(app)
      .get('/api/v1/usuarios')
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('permite a admin_productor listar usuarios con paginación meta', async () => {
    const res = await request(app)
      .get('/api/v1/usuarios')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 2 });
  });

  it('permite a admin_productor crear un técnico con contraseña hasheada y predios asignados', async () => {
    const res = await request(app)
      .post('/api/v1/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre_completo: 'Técnico Nuevo Demo',
        correo: 'tecnico.nuevo@senaagro.test',
        contrasena: 'PasswordSegura2026!',
        rol: 'tecnico_agronomo',
        predios_asignados: [farmId]
      });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.id).toBe(newUserId);
    expect(mockUsersRepo.createUserWithFarms).toHaveBeenCalledTimes(1);
    const callArg = mockUsersRepo.createUserWithFarms.mock.calls[0][0];
    expect(callArg.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('rechaza rol legado superadmin con 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .post('/api/v1/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre_completo: 'No Permitido',
        correo: 'legacy@senaagro.test',
        contrasena: 'PasswordSegura2026!',
        rol: 'superadmin'
      });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
