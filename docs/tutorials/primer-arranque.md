# Tutorial — Primer Arranque Local en 5 Minutos

Al terminar este tutorial tendrás corriendo localmente `backend/` (Express + PostgreSQL), `frontend/` (Vue 3 + Quasar 2) y las dos suites de pruebas automatizadas en verde.

## Prerrequisitos
- Node.js `>= 20 LTS` y `npm >= 10`
- Git
- Una cadena de conexión PostgreSQL 15+ (`DATABASE_URL` de Supabase Postgres `dev`, Neon, RDS o Postgres local)

---

## Paso 1 — Clonar y posicionarse en `develop`
```bash
git clone https://github.com/EdwardBlanco/Proyecto-Agro.git
cd Proyecto-Agro
git checkout develop
git pull origin develop
```

## Paso 2 — Configurar y probar el Backend (`backend/`)
```bash
cd backend
cp .env.example .env
```
Edita `backend/.env` completando:
- `DATABASE_URL`: cadena estándar `postgresql://usuario:clave@host:puerto/base`
- `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET`: cadenas aleatorias de al menos 32 caracteres

Instala dependencias, aplica migraciones + seeds ficticios y corre pruebas:
```bash
npm ci
npm run db:migrate
npm run db:seed
npm test
npm run dev
```
Verifica en una nueva terminal que responde saludable (`200 OK`):
```bash
curl http://localhost:3000/api/v1/health
```

## Paso 3 — Configurar y levantar el Frontend (`frontend/`)
En otra terminal desde la raíz de `Proyecto-Agro`:
```bash
cd frontend
cp .env.example .env
```
Verifica que `frontend/.env` contenga:
```env
VITE_APP_NAME=SENAagro
VITE_API_URL=http://localhost:3000/api/v1
```
Instala dependencias, ejecuta pruebas y levanta Vite:
```bash
npm ci
npm test
npm run build
npm run dev
```
Abre `http://localhost:5173`.

## Paso 4 — Cuentas Demo Ficticias (`dev`)
El script `npm run db:seed` crea 3 cuentas ficticias con contraseña `AgroDemo2026!`:

| Rol | Correo |
|---|---|
| `admin_productor` | `admin.demo@senaagro.test` |
| `tecnico_agronomo` | `tecnico.demo@senaagro.test` |
| `operario_campo` | `operario.demo@senaagro.test` |

## Solución Rápida de Problemas
- **`GET /api/v1/health` responde `503 DB_UNAVAILABLE`:** revisa `DATABASE_URL` y `DATABASE_SSL=true` en `backend/.env`.
- **Error de alias `@/` al correr Vitest:** ejecuta `npm test` **dentro** de la carpeta `frontend/` (no desde la raíz con `--prefix`).
