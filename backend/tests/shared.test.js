import { jest } from '@jest/globals';
import errorHandler from '../src/middlewares/errorHandler.js';
import AppError from '../src/shared/errors/AppError.js';

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Shared ErrorHandler & PostgreSQL SQLSTATE mapping', () => {
  it('mapea AppError al sobre uniforme { ok: false, error: { code, message } }', () => {
    const res = createMockRes();
    errorHandler(new AppError('Carencia activa hasta 2026-12-20', 409, 'CARENCIA_ACTIVA'), {}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      ok: false,
      error: {
        code: 'CARENCIA_ACTIVA',
        message: 'Carencia activa hasta 2026-12-20'
      }
    });
  });

  it('mapea PostgreSQL 23505 (unique_violation) a 409 DUPLICATE_RESOURCE', () => {
    const res = createMockRes();
    errorHandler({ code: '23505', detail: 'Key (correo) already exists.' }, {}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'DUPLICATE_RESOURCE' })
      })
    );
  });

  it('mapea PostgreSQL P0001 (excepción de trigger PL/pgSQL) a 409 BUSINESS_RULE_VIOLATION', () => {
    const res = createMockRes();
    errorHandler({ code: 'P0001', message: 'EPP vencido: aplicación bloqueada' }, {}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      ok: false,
      error: {
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'EPP vencido: aplicación bloqueada'
      }
    });
  });

  it('mapea PostgreSQL 22P02 (invalid_text_representation) a 400 INVALID_IDENTIFIER', () => {
    const res = createMockRes();
    errorHandler({ code: '22P02', message: 'invalid input syntax for type uuid' }, {}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'INVALID_IDENTIFIER' })
      })
    );
  });
});
