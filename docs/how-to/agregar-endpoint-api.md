# How-to — Agregar un Endpoint `/api/v1` en el Backend

Todo endpoint nuevo sigue la arquitectura en capas de `backend/src/`:

```text
routes -> middlewares (validateJwt, authorizeRole, validateZod) -> controller -> service -> repository -> PostgreSQL (pg)
```

## Pasos
1. **Verifica el contrato primero:** confirma ruta, payload, roles y códigos de error en [docs/reference/api.md](../reference/api.md).
2. **Define el esquema Zod** en `backend/src/validators/<modulo>.validator.js` con mensajes en español.
3. **Crea el repositorio SQL parametrizado** en `backend/src/repositories/<modulo>.repository.js`:
   - Usa siempre `query(sql, params)` o `withTransaction(async (client) => ...)` de `src/config/db.js`.
   - **Nunca** concatenes variables en el SQL (usa `$1, $2, ...`).
   - Aplica aislamiento multi-predio filtrando por `usuarios_predios.activo = TRUE` o `predios.propietario_id`.
4. **Implementa la lógica en `services/<modulo>.service.js`:**
   - Lanza `new AppError(mensaje, statusCode, 'CODIGO_NEGOCIO', details)` ante violaciones de negocio (`404`, `409`, `422`).
   - Registra auditoría con `authRepository.logAudit(...)` cuando modifiques datos críticos.
5. **Crea el controlador (`controllers/<modulo>.controller.js`):**
   - Responde exclusivamente con `sendSuccess(res, data, meta)` o `sendCreated(res, data)` de `src/shared/http/response.js` (sobre `{ ok: true, data, meta? }`).
   - Delega cualquier error a `next(error)` (lo normaliza `errorHandler.js`).
6. **Monta las rutas en `routes/<modulo>.routes.js` y `src/app.js`:**
   - Protege con `validateJwt`, `authorizeRole(...)` (usando únicamente los 4 roles oficiales) y `validateZod({ params, query, body })`.
7. **Agrega pruebas Supertest en `backend/tests/<modulo>.test.js`:**
   - Incluye al menos 1 camino feliz, 1 error de validación Zod (`400`) y 1 prueba negativa de seguridad/negocio (`401`/`403`/`409`).
   - Verifica `cd backend && npm test`.
