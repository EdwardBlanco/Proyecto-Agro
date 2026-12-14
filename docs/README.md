# Índice de Documentación — SENAagro (Diátaxis)

Esta documentación sigue una estructura **Diátaxis ligera** para que cualquier integrante del equipo o agente IA encuentre en segundos exactamente lo que necesita sin mezclar teoría, recetas ni contratos.

---

## 1. Tutorials *(Aprender haciendo — primera vez en el proyecto)*
- [primer-arranque.md](./tutorials/primer-arranque.md) — Levantar `backend/` + `frontend/` + PostgreSQL (`DATABASE_URL`) + pruebas en 5 minutos.

## 2. How-to Guides *(Resolver una tarea técnica concreta)*
- [crear-migracion-postgres.md](./how-to/crear-migracion-postgres.md) — Cómo escribir migraciones SQL 3FN portables (sin `auth.uid()` ni `DROP CASCADE`) y seeds idempotentes.
- [agregar-endpoint-api.md](./how-to/agregar-endpoint-api.md) — Cómo implementar un endpoint `/api/v1` en capas (`routes → controller → service → repository`) con Zod, RBAC y Supertest.
- [conectar-vista-frontend.md](./how-to/conectar-vista-frontend.md) — Cómo consumir `/api/v1` desde `api.js` implementando los 6 estados UI, fechas `America/Bogota` y tests Vitest offline.
- [flujo-git-y-pr.md](./how-to/flujo-git-y-pr.md) — Convenciones de ramas desde `develop`, Conventional Commits y checklist DoD de 6 puntos.

## 3. Reference *(Especificación exacta y contratos congelados)*
- [api.md](./reference/api.md) — Contratos `/api/v1/*` (`API-001..API-019`), sobre `{ ok, data/error }`, códigos HTTP y protocolo IoT.
- [modelo-relacional-3fn.md](./reference/modelo-relacional-3fn.md) — Diagrama ER 3FN PostgreSQL estándar, diccionario de tablas, índices y triggers de negocio.
- [requisitos.md](./reference/requisitos.md) — Requisitos funcionales EARS (`RF-00A..RF-39`), no funcionales (`RNF-01..RNF-20`), reglas `RN-01..RN-06` y matriz RBAC.
- [historias-de-usuario.md](./reference/historias-de-usuario.md) — Historias `HU-001..HU-028` con criterios *Given / When / Then*.
- [especificacion-pantallas-y-wireframes.md](./reference/especificacion-pantallas-y-wireframes.md) — Inventario `SCR-001..SCR-014`, wireframes estructurales y matriz de 6 estados UI.

## 4. Explanation *(Contexto y porqué de las decisiones)*
- [decisiones.md](./explanation/decisiones.md) — Registro de Decisiones de Arquitectura (`ADR-001..ADR-021`), incluida la portabilidad PostgreSQL sin *vendor lock-in* (`ADR-021`).
- [mapa-de-procesos.md](./explanation/mapa-de-procesos.md) — Flujos de negocio y secuencias críticas en Mermaid por rol.

---

> **Nota sobre histórico:** La carpeta `docs/historico-linea-base/` conserva artefactos previos de la línea base académica únicamente como respaldo histórico. No debe usarse como contrato para nuevas implementaciones.
