# SENAagro — Plataforma de Gestión Agropecuaria, Trazabilidad ICA y Agrotrónica IoT

Sistema web integral diseñado para productores agropecuarios de Santander (San Gil, Socorro y región) para gestionar predios multisector (`hortalizas`, `hongos`, `apicultura` y `perennes`), planificación fenológica/GDD, trazabilidad fitosanitaria inalterable bajo normativa BPA del ICA, monitoreo agrotrónico IoT con simulador Node y rentabilidad financiera por ciclo productivo.

---

## Arquitectura Oficial (Opción A — 0 % *Vendor Lock-in*)

| Capa | Tecnología | Propósito |
|---|---|---|
| **Frontend (SPA/PWA)** | Vue 3 + Quasar 2 + Pinia 3 + Vite + Leaflet/OpenStreetMap | Interfaz responsiva (`320 px` en campo hasta escritorio), alto contraste solar, cola offline persistente y mapas OSM. Desplegado en **Vercel**. |
| **Backend API REST** | Node.js 20 (ESM) + Express (`/api/v1`) + `pg` + **Zod** + `bcryptjs` + `jsonwebtoken` + **`pdfkit`** | Autenticación propia (`JWT 15m` + `refresh` revocable en `sesiones`), RBAC de 4 roles, aislamiento multi-predio, reglas de negocio, ingesta IoT (`X-Device-Key`) y generación de Reporte Oficial PDF ICA (`RF-32`). Compatible con servidor Node y Vercel Functions. |
| **Base de Datos** | **PostgreSQL 15+ estándar** (vía `DATABASE_URL`) | Esquema 3FN portable (Supabase se usa únicamente como servidor PostgreSQL gestionado; intercambiable por Neon, RDS, VPS o Docker cambiando solo `DATABASE_URL`), unidades SI (`m²`, `kg`, `L`), `NUMERIC` COP y triggers ICA/SHA-256/EPP/FIFO. |
| **Simulador Agrotrónico** | Node.js (`simulador/`) | Simula nodos autónomos (riego, microclima hongos, colmena apicultura) con polling de umbrales, buffer offline y reintentos (`RF-20`, `RNF-18`, hasta 10 nodos concurrentes). |
| **Complemento Climático** | Open-Meteo API (`frontend/src/services/weather.js`) | Widget climático referencial (gratuito, sin API key). No reemplaza sensores IoT para GDD (`RF-18`). |

---

## Inicio Rápido

```bash
# 1. Backend API (PostgreSQL estándar vía DATABASE_URL)
cd backend
cp .env.example .env      # Configurar DATABASE_URL y secretos JWT
npm ci
npm run db:migrate        # Aplica migraciones SQL 3FN
npm run db:seed           # Carga datos 100 % ficticios de desarrollo
npm test                  # 6/6 suites Jest + Supertest
npm run dev               # http://localhost:3000

# 2. Frontend SPA (en otra terminal)
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:3000/api/v1
npm ci
npm test                  # 12/12 archivos Vitest
npm run build             # Build de producción
npm run dev               # http://localhost:5173
```

Para el paso a paso completo con credenciales demo ficticias y solución de errores frecuentes, consulta [docs/tutorials/primer-arranque.md](./docs/tutorials/primer-arranque.md).

---

## Documentación Técnica (Estructura Diátaxis)

Consulta el índice completo en [docs/README.md](./docs/README.md) y la guía para agentes/desarrolladores en [AGENTS.md](./AGENTS.md):

| Cuadrante | Propósito | Documentos clave |
|---|---|---|
| **Tutorials** | Puesta en marcha paso a paso | [primer-arranque.md](./docs/tutorials/primer-arranque.md) |
| **How-to Guides** | Resolver tareas concretas del día a día | [crear-migracion-postgres.md](./docs/how-to/crear-migracion-postgres.md) · [agregar-endpoint-api.md](./docs/how-to/agregar-endpoint-api.md) · [conectar-vista-frontend.md](./docs/how-to/conectar-vista-frontend.md) · [flujo-git-y-pr.md](./docs/how-to/flujo-git-y-pr.md) |
| **Reference** | Contratos, tablas, requisitos y pantallas exactas | [api.md](./docs/reference/api.md) · [modelo-relacional-3fn.md](./docs/reference/modelo-relacional-3fn.md) · [requisitos.md](./docs/reference/requisitos.md) · [historias-de-usuario.md](./docs/reference/historias-de-usuario.md) · [especificacion-pantallas-y-wireframes.md](./docs/reference/especificacion-pantallas-y-wireframes.md) |
| **Explanation** | Decisiones de arquitectura y procesos de negocio | [decisiones.md](./docs/explanation/decisiones.md) (`ADR-001..ADR-021`) · [mapa-de-procesos.md](./docs/explanation/mapa-de-procesos.md) |
