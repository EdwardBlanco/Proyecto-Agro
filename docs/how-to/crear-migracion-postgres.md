# How-to — Crear una Migración SQL 3FN Portable en PostgreSQL

Esta guía explica cómo agregar o modificar tablas en `backend/db/migrations/` manteniendo **0 % *vendor lock-in*** (`ADR-021`).

## Reglas Obligatorias
1. **PostgreSQL 15+ estándar puro:** prohibido referenciar `auth.users`, `auth.uid()`, `supabase_realtime` o extensiones propietarias de un hosting específico.
2. **Idempotente y aditiva:** usa siempre `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS` y `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`. **Prohibido `DROP TABLE CASCADE`** y prohibido editar migraciones ya fusionadas en `develop`.
3. **Tipos de datos estrictos:**
   - Identificadores: `UUID PRIMARY KEY DEFAULT gen_random_uuid()` (o `BIGINT GENERATED ALWAYS AS IDENTITY` para series de tiempo / `auditoria` / `libro_oficial_ica`).
   - Texto: `TEXT` (no `VARCHAR(n)` arbitrario).
   - Dinero y medidas SI (`RNF-09`): `NUMERIC(14,2)` para `COP` y `NUMERIC(12,4)` para cantidades SI (`m²`, `kg`, `L`). **Nunca `FLOAT`**.
   - Fechas: `TIMESTAMPTZ NOT NULL DEFAULT NOW()` (UTC) para eventos y `DATE` para fechas calendario.
4. **Índices en todas las llaves foráneas:** PostgreSQL no crea índices automáticos en FKs; declara un índice `CREATE INDEX IF NOT EXISTS <tabla>_<col>_idx ON <tabla> (<col>);` por cada FK.

## Pasos
1. Crea el archivo consecutivo en `backend/db/migrations/`, por ejemplo `002_catalogos_agronomicos.sql`.
2. Revisa que los nombres de tabla y columnas coincidan con [modelo-relacional-3fn.md](../reference/modelo-relacional-3fn.md).
3. Ejecuta el runner contra tu base `dev`:
   ```bash
   cd backend
   npm run db:migrate
   ```
4. Verifica idempotencia volviendo a correr `npm run db:migrate` (debe reportar `[migrate] Omitida (ya aplicada)`).
5. Si el cambio agrega datos base de desarrollo, añádelos con `ON CONFLICT ... DO NOTHING` en `backend/db/seeds/` y verifica `npm run db:seed`.
