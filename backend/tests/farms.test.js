import { jest } from '@jest/globals';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const operarioId = '33333333-3333-4333-8333-333333333333';
const farmId = '22222222-2222-4222-8222-222222222222';

const usersById = {
  [adminId]: { id: adminId, nombre_completo: 'Admin Demo', correo: 'admin@senaagro.test', rol: 'admin_productor', activo: true },
  [operarioId]: { id: operarioId, nombre_completo: 'Operario Demo', correo: 'op@senaagro.test', rol: 'operario_campo', activo: true }
};

const sampleFarm = {
  id: farmId,
  codigo_ica: 'ICA-68679-01',
  nombre: 'Finca El Mirador Demo',
  departamento: 'Santander',
  municipio: 'San Gil',
  area_total_m2: '45000.00',
  propietario_id: adminId,
  activo: true
};

const mockAuthRepo = {
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(async (id) => usersById[id] || null),
  findUserFarmIds: jest.fn(async () => [farmId]),
  createSession: jest.fn(),
  findActiveSessionByHash: jest.fn(),
  revokeSessionByHash: jest.fn(),
  revokeAllUserSessions: jest.fn(),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

const mockFarmsRepo = {
  listFarms: jest.fn(async () => ({ items: [sampleFarm], total: 1 })),
  findFarmById: jest.fn(async (id) => (id === farmId ? sampleFarm : null)),
  createFarm: jest.fn(async (payload, ownerId) => ({
    ...sampleFarm,
    ...payload,
    propietario_id: ownerId
  })),
  updateFarm: jest.fn(async (id, payload) => ({ ...sampleFarm, ...payload })),
  listTerritorialCatalog: jest.fn(async () => ({
    departamentos: [{ id: 1, codigo_dane: '68', nombre: 'Santander' }],
    municipios: [{ id: 1, departamento_id: 1, codigo_dane: '68679', nombre: 'San Gil', es_por_defecto: true }]
  }))
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

jest.unstable_mockModule('../src/repositories/farms.repository.js', () => ({
  ...mockFarmsRepo,
  default: mockFarmsRepo
}));

const { generateAccessToken } = await import('../src/middlewares/validateJwt.js');
const { default: app } = await import('../src/app.js');

describe('Farms API (/api/v1/predios)', () => {
  const adminToken = generateAccessToken(usersById[adminId]);
  const operarioToken = generateAccessToken(usersById[operarioId]);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lista los predios visibles para cualquier rol autenticado', async () => {
    const res = await request(app)
      .get('/api/v1/predios')
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].nombre).toBe('Finca El Mirador Demo');
  });

  it('retorna catálogo territorial Santander incluyendo es_por_defecto', async () => {
    const res = await request(app)
      .get('/api/v1/predios/catalogo-territorial')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.municipios[0].es_por_defecto).toBe(true);
  });

  it('crea predio convirtiendo area_total_ha a SI area_total_m2', async () => {
    const res = await request(app)
      .post('/api/v1/predios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: 'Predio San Gil Nuevo',
        municipio: 'San Gil',
        departamento: 'Santander',
        area_total_ha: 2.5
      });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(mockFarmsRepo.createFarm).toHaveBeenCalledWith(
      expect.objectContaining({ area_total_m2: 25000 }),
      adminId
    );
  });

  it('bloquea con 403 creación de predio por operario_campo', async () => {
    const res = await request(app)
      .post('/api/v1/predios')
      .set('Authorization', `Bearer ${operarioToken}`)
      .send({ nombre: 'No Autorizado', area_total_m2: 1000 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('rechaza UUID inválido en /:id con 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .get('/api/v1/predios/no-es-uuid')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
