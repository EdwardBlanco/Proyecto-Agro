import { jest } from '@jest/globals';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const tecnicoId = '22222222-2222-4222-8222-222222222221';
const operarioId = '33333333-3333-4333-8333-333333333333';
const farmAId = '22222222-2222-4222-8222-222222222222';
const farmBId = '99999999-9999-4999-8999-999999999999';
const unitAId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const unitBId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const usersById = {
  [adminId]: { id: adminId, nombre_completo: 'Admin Demo', correo: 'admin@senaagro.test', rol: 'admin_productor', activo: true },
  [tecnicoId]: { id: tecnicoId, nombre_completo: 'Técnico Demo', correo: 'tecnico@senaagro.test', rol: 'tecnico_agronomo', activo: true },
  [operarioId]: { id: operarioId, nombre_completo: 'Operario Demo', correo: 'op@senaagro.test', rol: 'operario_campo', activo: true }
};

const sampleUnitA = {
  id: unitAId,
  predio_id: farmAId,
  codigo: 'U-HORT-01',
  nombre: 'Invernadero Pimentón Norte',
  tipo_explotacion: 'hortalizas',
  area_m2: '2500.00',
  capacidad_valor: null,
  unidad_medida: 'm2',
  estado: 'activa',
  predio_nombre: 'Finca El Mirador Demo'
};

const mockAuthRepo = {
  findUserByEmail: jest.fn(),
  findUserById: jest.fn(async (id) => usersById[id] || null),
  findUserFarmIds: jest.fn(async (id) => (id === adminId ? [farmAId, farmBId] : [farmAId])),
  createSession: jest.fn(),
  findActiveSessionByHash: jest.fn(),
  revokeSessionByHash: jest.fn(),
  revokeAllUserSessions: jest.fn(),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

const mockUnitsRepo = {
  listUnits: jest.fn(async () => ({ items: [sampleUnitA], total: 1 })),
  findUnitById: jest.fn(async (id, user) => {
    if (id === unitAId) return sampleUnitA;
    if (id === unitBId && user.id === adminId) return { ...sampleUnitA, id: unitBId, predio_id: farmBId };
    return null;
  }),
  findAccessibleFarmById: jest.fn(async (predioId, userId) => {
    if (predioId === farmAId) return { id: farmAId, nombre: 'Finca El Mirador Demo', activo: true };
    if (predioId === farmBId && userId === adminId) return { id: farmBId, nombre: 'Predio Externo', activo: true };
    return null;
  }),
  createUnit: jest.fn(async (payload) => ({
    ...sampleUnitA,
    ...payload,
    id: 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  })),
  updateUnit: jest.fn(async (id, payload) => ({
    ...sampleUnitA,
    ...payload,
    id
  }))
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

jest.unstable_mockModule('../src/repositories/units.repository.js', () => ({
  ...mockUnitsRepo,
  default: mockUnitsRepo
}));

const { generateAccessToken } = await import('../src/middlewares/validateJwt.js');
const { default: app } = await import('../src/app.js');

describe('Units API (/api/v1/unidades)', () => {
  const adminToken = generateAccessToken(usersById[adminId]);
  const tecnicoToken = generateAccessToken(usersById[tecnicoId]);
  const operarioToken = generateAccessToken(usersById[operarioId]);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rechaza peticiones sin token con 401 AUTH_TOKEN_MISSING', async () => {
    const res = await request(app).get('/api/v1/unidades');

    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('AUTH_TOKEN_MISSING');
  });

  it('lista unidades productivas filtrando por predio_id para cualquier rol autenticado', async () => {
    const res = await request(app)
      .get(`/api/v1/unidades?predio_id=${farmAId}`)
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].tipo_explotacion).toBe('hortalizas');
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(mockUnitsRepo.listUnits).toHaveBeenCalledWith(
      expect.objectContaining({
        predio_id: farmAId,
        page: 1,
        limit: 20
      })
    );
  });

  it('permite a tecnico_agronomo crear unidad productiva con discriminador oficial y registra auditoría', async () => {
    const res = await request(app)
      .post('/api/v1/unidades')
      .set('Authorization', `Bearer ${tecnicoToken}`)
      .send({
        predio_id: farmAId,
        codigo: 'U-HONG-02',
        nombre: 'Sala Orellanas Sur',
        tipo_explotacion: 'hongos',
        area_ha: 0.15
      });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(mockUnitsRepo.createUnit).toHaveBeenCalledWith(
      expect.objectContaining({
        predio_id: farmAId,
        codigo: 'U-HONG-02',
        tipo_explotacion: 'hongos',
        area_m2: 1500
      })
    );
    expect(mockAuthRepo.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: tecnicoId,
        accion: 'UNIT_CREATE',
        entidad: 'unidades_productivas'
      })
    );
  });

  it('bloquea con 403 FORBIDDEN_ROLE creación de unidad por operario_campo', async () => {
    const res = await request(app)
      .post('/api/v1/unidades')
      .set('Authorization', `Bearer ${operarioToken}`)
      .send({
        predio_id: farmAId,
        codigo: 'U-APIC-01',
        nombre: 'Apiario No Autorizado',
        tipo_explotacion: 'apicultura',
        area_m2: 800
      });

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('rechaza tipo_explotacion fuera de catálogo oficial (ej. ganaderia) con 400 VALIDATION_ERROR en español', async () => {
    const res = await request(app)
      .post('/api/v1/unidades')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        predio_id: farmAId,
        codigo: 'U-GAN-01',
        nombre: 'Potrero Ganadero',
        tipo_explotacion: 'ganaderia',
        area_m2: 5000
      });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toMatch(/Tipo de explotación inválido/i);
  });

  it('retorna 404 FARM_NOT_FOUND si intenta crear unidad en un predio no asignado', async () => {
    const res = await request(app)
      .post('/api/v1/unidades')
      .set('Authorization', `Bearer ${tecnicoToken}`)
      .send({
        predio_id: farmBId,
        codigo: 'U-PERE-01',
        nombre: 'Lote Café Ajeno',
        tipo_explotacion: 'perennes',
        area_m2: 1000
      });

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('FARM_NOT_FOUND');
    expect(mockUnitsRepo.createUnit).not.toHaveBeenCalled();
  });

  it('permite a tecnico_agronomo actualizar unidad existente de su predio y registra auditoría', async () => {
    const res = await request(app)
      .patch(`/api/v1/unidades/${unitAId}`)
      .set('Authorization', `Bearer ${tecnicoToken}`)
      .send({
        estado: 'en_carencia',
        area_m2: 2600
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.estado).toBe('en_carencia');
    expect(mockAuthRepo.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: tecnicoId,
        accion: 'UNIT_UPDATE',
        entidad: 'unidades_productivas',
        entidadId: unitAId
      })
    );
  });

  it('retorna 404 UNIT_NOT_FOUND al consultar o editar unidad de predio no asignado', async () => {
    const res = await request(app)
      .get(`/api/v1/unidades/${unitBId}`)
      .set('Authorization', `Bearer ${operarioToken}`);

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('UNIT_NOT_FOUND');
  });
});
