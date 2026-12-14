# CLAUDE.md — Contexto para Agentes IA (`SENAagro`)

> Este archivo se mantiene sincronizado con [AGENTS.md](./AGENTS.md). **Lee siempre `AGENTS.md` y el índice Diátaxis en [docs/README.md](./docs/README.md) antes de editar código.**

## Reglas Clave (Resumen Ejecutivo)
1. **Arquitectura Opción A (0 % *vendor lock-in*):** `backend/` (Node.js 20 ESM + Express `/api/v1` + `pg` vía `DATABASE_URL` + Zod + `bcryptjs` + `jsonwebtoken` + `pdfkit`) + **PostgreSQL 15+ estándar** + `frontend/` (Vue 3 + Quasar 2 + Pinia 3 + Vite + Leaflet).
2. **Prohibiciones absolutas:**
   - NO usar `@supabase/supabase-js` en `frontend/`.
   - NO usar `auth.users`, `auth.uid()` ni `DROP TABLE CASCADE` en migraciones SQL.
   - NO usar Deno Edge Functions ni `mongoose`/MongoDB.
   - NO usar `new Date().toISOString().slice(0, 10)` para fechas locales (usar `frontend/src/services/dates.js` en `America/Bogota`).
   - NO inventar fallbacks silenciosos con datos quemados cuando falle la API.
3. **Verificación obligatoria antes de entregar cambios:**
   - `cd backend && npm test`
   - `cd frontend && npm test && npm run build`
4. **Contratos y guías (Diátaxis):**
   - Contratos exactos: `docs/reference/{api,modelo-relacional-3fn,requisitos,historias-de-usuario,especificacion-pantallas-y-wireframes}.md`
   - Recetas rápidas: `docs/how-to/{crear-migracion-postgres,agregar-endpoint-api,conectar-vista-frontend,flujo-git-y-pr}.md`
   - Decisiones técnicas: `docs/explanation/decisiones.md` (`ADR-001..ADR-021`)
