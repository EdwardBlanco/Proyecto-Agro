import { jest } from '@jest/globals';
import request from 'supertest';

const mockTestDatabaseConnection = jest.fn();

jest.unstable_mockModule('../src/config/db.js', () => ({
  getPool: jest.fn(),
  query: jest.fn(),
  withTransaction: jest.fn(),
  testDatabaseConnection: mockTestDatabaseConnection,
  getDatabaseStatus: jest.fn(() => 'connected'),
  closePool: jest.fn(),
  default: {
    getPool: jest.fn(),
    query: jest.fn(),
    withTransaction: jest.fn(),
    testDatabaseConnection: mockTestDatabaseConnection,
    getDatabaseStatus: jest.fn(() => 'connected'),
    closePool: jest.fn()
  }
}));

const { default: app } = await import('../src/app.js');

describe('Health Endpoints (/api/health y /api/v1/health)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('responde 200 con sobre uniforme { ok: true, data } cuando PostgreSQL responde SELECT 1', async () => {
    mockTestDatabaseConnection.mockResolvedValueOnce(true);

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toMatchObject({
      status: 'healthy',
      db: 'connected',
      engine: 'postgresql'
    });
    expect(typeof res.body.data.ts).toBe('string');
  });

  it('expone alias /api/health respondiendo 200', async () => {
    mockTestDatabaseConnection.mockResolvedValueOnce(true);

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.db).toBe('connected');
  });

  it('responde 503 DB_UNAVAILABLE cuando PostgreSQL no está disponible', async () => {
    mockTestDatabaseConnection.mockResolvedValueOnce(false);

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('DB_UNAVAILABLE');
  });
});
