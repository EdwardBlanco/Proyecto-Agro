import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import request from 'supertest';

const adminId = '11111111-1111-4111-8111-111111111111';
const farmId = '22222222-2222-4222-8222-222222222222';
const passwordHash = await bcrypt.hash('AgroDemo2026!', 4);

const activeAdmin = {
  id: adminId,
  nombre_completo: 'Administrador Demo',
  correo: 'admin.demo@senaagro.test',
  password_hash: passwordHash,
  rol: 'admin_productor',
  telefono: '3000000001',
  fecha_vencimiento_epp: '2027-06-01',
  activo: true
};

const mockSessions = new Map();

const mockAuthRepo = {
  findUserByEmail: jest.fn(async (email) =>
    email.toLowerCase() === activeAdmin.correo ? activeAdmin : null
  ),
  findUserById: jest.fn(async (id) => (id === adminId ? activeAdmin : null)),
  findUserFarmIds: jest.fn(async () => [farmId]),
  createSession: jest.fn(async ({ usuarioId, refreshTokenHash, expiraEn }) => {
    const session = { id: 'sess-1', usuario_id: usuarioId, refresh_token_hash: refreshTokenHash, expira_en: expiraEn, revocado_en: null };
    mockSessions.set(refreshTokenHash, session);
    return session;
  }),
  findActiveSessionByHash: jest.fn(async (hash) => {
    const s = mockSessions.get(hash);
    return s && !s.revocado_en ? s : null;
  }),
  revokeSessionByHash: jest.fn(async (hash) => {
    const s = mockSessions.get(hash);
    if (s) s.revocado_en = new Date().toISOString();
  }),
  revokeAllUserSessions: jest.fn(async () => {
    mockSessions.clear();
  }),
  updateUserPassword: jest.fn(),
  logAudit: jest.fn()
};

jest.unstable_mockModule('../src/repositories/auth.repository.js', () => ({
  ...mockAuthRepo,
  default: mockAuthRepo
}));

const { default: app } = await import('../src/app.js');

describe('Auth API (/api/v1/auth)', () => {
  beforeEach(() => {
    mockSessions.clear();
    jest.clearAllMocks();
  });

  it('autentica correctamente emitiendo access_token, refresh_token y usuario sin password_hash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ correo: 'admin.demo@senaagro.test', contrasena: 'AgroDemo2026!' });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.access_token).toBeTruthy();
    expect(res.body.data.refresh_token).toBeTruthy();
    expect(res.body.data.usuario.rol).toBe('admin_productor');
    expect(res.body.data.usuario.predios_asignados).toEqual([farmId]);
    expect(res.body.data.usuario.password_hash).toBeUndefined();
  });

  it('rechaza con 401 credenciales inválidas', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ correo: 'admin.demo@senaagro.test', contrasena: 'Incorrecta!' });

    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rechaza con 400 correo mal formado mediante Zod', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ correo: 'no-es-correo', contrasena: '123' });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('permite consultar /me con Bearer token y bloquea sin token (401)', async () => {
    const noToken = await request(app).get('/api/v1/auth/me');
    expect(noToken.status).toBe(401);
    expect(noToken.body.error.code).toBe('AUTH_TOKEN_MISSING');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ correo: 'admin.demo@senaagro.test', contrasena: 'AgroDemo2026!' });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.access_token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.ok).toBe(true);
    expect(meRes.body.data.correo).toBe('admin.demo@senaagro.test');
  });

  it('rota el refresh_token en /refresh y revoca sesión en /logout', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ correo: 'admin.demo@senaagro.test', contrasena: 'AgroDemo2026!' });

    const initialRefresh = loginRes.body.data.refresh_token;

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: initialRefresh });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.access_token).toBeTruthy();
    expect(refreshRes.body.data.refresh_token).not.toBe(initialRefresh);

    // Reutilizar el refresh antiguo debe fallar con 401
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: initialRefresh });
    expect(reuseRes.status).toBe(401);

    // Logout revoca el nuevo refresh token
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refresh_token: refreshRes.body.data.refresh_token });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: refreshRes.body.data.refresh_token });
    expect(afterLogout.status).toBe(401);
  });
});
