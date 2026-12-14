# AGENTS.md — Guía Operativa del Repositorio (`SENAagro`)

> Archivo de referencia rápida en la raíz de `Proyecto-Agro` para que cualquier desarrollador o agente IA trabaje alineado desde el primer turno.

## 1. Arquitectura Oficial (Opción A — 0 % *Vendor Lock-in*)

- **Backend API (`backend/`):** **Node.js 20 (ESM) + Express (`/api/v1`) + `pg` + Zod + `bcryptjs` + `jsonwebtoken` + `pdfkit`** en capas limpias (`routes → controllers → services → repositories`).
- **Base de Datos (`backend/db/`):** **PostgreSQL 15+ estándar** conectado exclusivamente vía `DATABASE_URL` (Supabase se usa **solo** como servidor PostgreSQL gestionado; cambiar de proveedor PostgreSQL = cambiar `DATABASE_URL` y correr `npm run db:migrate`).
  - **PROHIBIDO:** `@supabase/supabase-js` en `frontend/`, `auth.users`/`auth.uid()` en SQL, Edge Functions Deno, `mongoose`/MongoDB y `DROP TABLE CASCADE`.
- **Frontend (`frontend/`):** **Vue 3 + Quasar 2 + Pinia 3 + Vite + Leaflet/OpenStreetMap**, consumiendo exclusivamente `/api/v1` mediante `frontend/src/services/api.js`.
- **Simulador IoT (`simulador/`):** Node.js autónomo (hasta 10 nodos concurrentes, buffer offline, `X-Device-Key` + `lecturaId`).

---

## 2. Mapa Diátaxis — Qué Leer Antes de Tocar Código

| Si necesitas… | Lee primero |
|---|---|
| Levantar el proyecto desde cero | [docs/tutorials/primer-arranque.md](./docs/tutorials/primer-arranque.md) |
| Crear una tabla o migración SQL | [docs/how-to/crear-migracion-postgres.md](./docs/how-to/crear-migracion-postgres.md) + [docs/reference/modelo-relacional-3fn.md](./docs/reference/modelo-relacional-3fn.md) |
| Agregar o modificar un endpoint `/api/v1` | [docs/how-to/agregar-endpoint-api.md](./docs/how-to/agregar-endpoint-api.md) + [docs/reference/api.md](./docs/reference/api.md) |
| Construir o conectar una vista Vue/Quasar | [docs/how-to/conectar-vista-frontend.md](./docs/how-to/conectar-vista-frontend.md) + [docs/reference/especificacion-pantallas-y-wireframes.md](./docs/reference/especificacion-pantallas-y-wireframes.md) |
| Entender un requisito, historia o rol RBAC | [docs/reference/requisitos.md](./docs/reference/requisitos.md) + [docs/reference/historias-de-usuario.md](./docs/reference/historias-de-usuario.md) |
| Entender el *por qué* de una decisión técnica | [docs/explanation/decisiones.md](./docs/explanation/decisiones.md) (`ADR-001..ADR-021`) + [docs/explanation/mapa-de-procesos.md](./docs/explanation/mapa-de-procesos.md) |
| Crear ramas, commits y PRs | [docs/how-to/flujo-git-y-pr.md](./docs/how-to/flujo-git-y-pr.md) |

*(La carpeta `docs/historico-linea-base/` es archivo histórico de solo lectura; la fuente de verdad vigente está en `docs/{tutorials,how-to,reference,explanation}/`.)*

---

## 3. Comandos Exactos de Verificación

### Backend (`backend/`)
```bash
cd backend
npm ci
npm run db:migrate      # Aplica migraciones SQL 3FN contra DATABASE_URL
npm run db:seed         # Carga datos 100 % ficticios e idempotentes (dev)
npm test                # Suite Jest + Supertest (100 % obligatoria en verde)
npm run dev             # Levanta API local en http://localhost:3000
```

### Frontend (`frontend/`)
```bash
cd frontend
npm ci
npm test                # Suite Vitest (ejecutar siempre desde frontend/)
npm run build           # Compilación de producción Vite
npm run dev             # Levanta SPA local en http://localhost:5173
```

---

## 4. Reglas Innegociables del Repositorio

1. **Contract-First (`docs/reference/api.md`):** Toda respuesta HTTP sigue el sobre uniforme `{ "ok": true, "data": ..., "meta"?: ... }` o `{ "ok": false, "error": { "code": "...", "message": "...en español...", "details"?: ... } }` con códigos `400/401/403/404/409/422/503` y validación **Zod**.
2. **Autenticación y RBAC en Backend (`RNF-04`, `RNF-13`):**
   - Exactamente **4 roles oficiales**: `admin_productor`, `tecnico_agronomo`, `operario_campo`, `nodo_iot_system` *(sin `superadmin`)*.
   - Auth propia: `bcrypt` + `JWT access 15m` + `refresh token` revocable en tabla `sesiones` + aislamiento multi-predio (`usuarios_predios.activo = TRUE`).
   - `cosechas` y `ventas` separadas físicamente; `operario_campo` y `tecnico_agronomo` tienen **0 acceso** a `ventas`, tarifas COP, costos y `vw_rentabilidad_ciclos`.
   - Endpoints IoT validan `X-Device-Key` contra su hash en BD (`401` ausente/inválida, `403` clave de otro dispositivo).
3. **Integridad Agronómica y Normativa ICA:**
   - **Cero nombres de cultivos quemados en código (`RNF-20`):** usar discriminador `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`) y catálogos cerrados (`RN-01`).
   - **Unidades SI y `NUMERIC` (`RNF-09`, `RN-05`):** persistir en `m²`, `kg`, `L` y `NUMERIC(14,2)` COP (prohibido `FLOAT` en dinero/acumulados).
   - **EPP y Carencia:** EPP vigente obligatorio para **todos los roles** en aplicaciones sanitarias; despacho validado únicamente vía `autorizar_despacho` (`RF-06` + `RF-26`).
   - **Libro Oficial ICA (`RNF-06`):** solo inserción (*append-only*) con cadena `SHA-256` por unidad y reporte oficial generado en Node con **`pdfkit`** (`RF-32`).
4. **Fechas y Zona Horaria:** Almacenar e intercambiar siempre **UTC ISO-8601 (`timestamptz`)** en BD y API. En frontend, usar exclusivamente `frontend/src/services/dates.js` (`America/Bogota`, `es-CO`); **prohibido** `new Date().toISOString().slice(0, 10)` para fechas locales.
5. **6 Estados UI y Cero Mocks Silenciosos:** Toda vista contempla `Loading`, `Empty`, `Error` (con reintento), `Partial/Stale-Offline`, `403` y `401`, soporta `320 px` (`4"`) con alto contraste solar y nunca oculta errores devolviendo datos ficticios.
6. **Cero Secretos y Git Limpio:** Nunca subir `.env`, credenciales reales ni contraseñas en `localStorage`. Ramas cortas desde `develop` + Conventional Commits + PR revisado.

---

## 5. Definition of Done (DoD — 6 Criterios Obligatorios)

- [ ] Cumple `docs/reference/requisitos.md`, `docs/reference/modelo-relacional-3fn.md` y `docs/reference/api.md`.
- [ ] Incluye validación real en servidor (Zod + constraints/triggers PostgreSQL) con mensajes en español.
- [ ] Incluye pruebas automatizadas (con al menos una **prueba negativa**) pasando en verde (`backend` Jest/Supertest y `frontend` Vitest/build).
- [ ] Registra auditoría en tabla `auditoria` (y `libro_oficial_ica` si modifica datos sanitarios).
- [ ] Verificado en entorno desplegado `dev` (no solo `localhost`), cubriendo los 6 estados UI si toca Frontend.
- [ ] PR revisado por al menos un par que ejecutó la rama e integrado limpiamente en `develop`.
