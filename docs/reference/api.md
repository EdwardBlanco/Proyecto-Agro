# Contrato de API BE ↔ FE ↔ IoT (`docs/reference/api.md`)

- **Versión:** `2.0 (Opción A — API REST /api/v1 sobre Node/Express + PostgreSQL Estándar)` | **Fecha:** `2026-12-14`
- **Arquitectura de transporte:**
  - **Capa única HTTP:** Backend propio **Node.js 20 + Express** bajo prefijo uniforme **`/api/v1/*`** (con alias público `GET /api/health` y `GET /api/v1/health`).
  - **Validación y seguridad:** Esquemas **Zod**, autenticación propia (`JWT access 15m` + `refresh` revocable en tabla `sesiones` + `bcrypt`), middleware RBAC (4 roles oficiales), aislamiento multi-predio y `X-Device-Key` hasheada para IoT.
  - **Reglas transaccionales multi-tabla:** Transacciones ACID PostgreSQL (`withTransaction` / funciones PL/pgSQL estándar sin `auth.uid()`).
  - **Reporte oficial ICA (`RF-32`):** Generado en Node con **`pdfkit`** (`POST /api/v1/libro-ica/reporte`).
- **Propósito:** Permitir que desarrollo de BD, Backend API, Frontend y QA trabajen en paralelo desde el día 1 de cada Sprint con contratos estables.

---

## 1. Convenciones Transversales Obligatorias

1. **Sobre uniforme de respuesta (Edge Functions y wrapper `api.js` en FE):**
   - **Éxito:**
     ```json
     {
       "ok": true,
       "data": {},
       "meta": { "page": 1, "limit": 20, "total": 45 }
     }
     ```
   - **Error:**
     ```json
     {
       "ok": false,
       "error": {
         "code": "CARENCIA_ACTIVA",
         "message": "No es posible despachar la cosecha: el ciclo tiene periodo de carencia activo hasta el 2026-12-12.",
         "details": { "fecha_liberacion_carencia": "2026-12-12" }
       }
     }
     ```
2. **Códigos HTTP obligatorios:**
   - `200 OK` / `201 Created` — operación exitosa.
   - `400 Bad Request` — JSON malformado o error de esquema Zod.
   - `401 Unauthorized` — JWT faltante/expirado o `X-Device-Key` ausente/inválida.
   - `403 Forbidden` — rol sin permiso, predio no asignado o `X-Device-Key` perteneciente a otro dispositivo.
   - `404 Not Found` — recurso inexistente o invisible por aislamiento multi-predio.
   - `409 Conflict` — violación de regla de negocio (`CARENCIA_ACTIVA`, `MADUREZ_NO_APT`, `EPP_VENCIDO`, `INSUMO_VENCIDO`, `STOCK_INSUFICIENTE`, `LIBRO_ICA_INMUTABLE`).
   - `422 Unprocessable Entity` — dato semánticamente inválido (valor fuera de catálogo cerrado `RN-01`, rango de fechas invertido).
   - `503 Service Unavailable` — fallo de conectividad con PostgreSQL en `GET /functions/v1/health`.
3. **Fechas y horas:** Siempre **ISO-8601 UTC** (`2026-11-30T18:45:00Z`) en API y BD; el frontend convierte a **`America/Bogota` (`es-CO`)** al renderizar y al capturar fechas locales.
4. **Paginación estándar:** `page` (default `1`) y `limit` (default `20`, máximo `100`). En PostgREST se traduce a `.range(from, to)` con `{ count: 'exact' }`.
5. **CORS:** Las Edge Functions solo permiten orígenes configurados en `ALLOWED_ORIGINS` (dominio Vercel `prod`/`preview` y `http://localhost:5173` en `dev`).

---

## 2. Inventario de Contratos REST (`/api/v1/*`)

| ID | Método y Ruta | RF / RN | Roles Permitidos | Estado |
|---|---|---|---|---|
| `API-000` | `POST /api/v1/auth/{login,refresh,logout}` · `GET /api/v1/auth/me` | Auth | Público / Autenticado | **Implementado (Etapa 1)** |
| `API-001` | `GET /api/v1/health` (alias `GET /api/health`) | Infra | Público | **Implementado (Etapa 1)** |
| `API-002` | `GET/POST/PATCH /api/v1/usuarios` · `PATCH /api/v1/usuarios/:id/estado` · `PATCH /api/v1/usuarios/me/contrasena` | `RF-00A`, `RF-00B` | `admin_productor` (`me/contrasena` todos) | **Implementado (Etapa 1)** |
| `API-003` | `GET/POST/PATCH /api/v1/predios` · `GET /api/v1/predios/catalogo-territorial` · `GET/POST/PATCH /api/v1/unidades` | `RF-01`, `RNF-09` | `admin_productor` (CRUD), otros (R sin tarifas) | **Predios en Etapa 1 / Unidades S0** |
| `API-004` | `GET/POST/PATCH /api/v1/catalogos/{especies,etapas,labores,insumos,unidades-conversion}` | `RF-10`, `RN-01`, `RNF-09` | `admin_productor`/`tecnico_agronomo` (CRUD), `operario_campo` (R) | Congelado (S1) |
| `API-005` | `GET/POST/PATCH /api/v1/ciclos` · `POST /api/v1/ciclos/:id/recalcular-cronograma` | `RF-02`, `RF-05`, `RF-18` | `admin_productor`, `tecnico_agronomo` (CRUD); `operario_campo` (R) | Congelado (S2) |
| `API-006` | `GET/POST/PATCH /api/v1/labores` (con `client_uuid` idempotente) | `RF-19`, `RF-37`, `RNF-18` | `admin_productor`, `tecnico_agronomo`, `operario_campo` (CR propias) | Congelado (S2) |
| `API-007` | `GET/POST /api/v1/cosechas` (separada de `ventas`, sin precios) | `RF-38`, `RNF-13` | `admin_productor`, `tecnico_agronomo`, `operario_campo` (CR) | Congelado (S3) |
| `API-008` | **`POST /api/v1/cosechas/:id/autorizar-despacho`** | **`RF-06`, `RF-26`, `RN-02`** | `admin_productor`, `tecnico_agronomo` | Congelado (S3/S5) |
| `API-009` | `GET/POST/PATCH /api/v1/clientes` · `GET/POST /api/v1/ventas` | `RF-31`, `RF-36`, `RNF-13` | **Exclusivo `admin_productor`** | Congelado (S3) |
| `API-010` | `GET /api/v1/finanzas/resumen` · `GET /api/v1/finanzas/ciclos/:id/rentabilidad` | `RF-13`, `RF-30`, `RN-05` | **Exclusivo `admin_productor`** | Congelado (S3) |
| `API-011` | `GET/POST /api/v1/inventario/lotes` · `GET/POST/PATCH /api/v1/epp` · `POST /api/v1/alertas/evaluar` | `RF-15`, `RF-16`, `RF-28` | `admin_productor`, `tecnico_agronomo`; `operario_campo` (R propio EPP) | Congelado (S4) |
| `API-012` | `GET/POST /api/v1/plagas` · `GET/POST /api/v1/analisis-agua` · `GET/POST /api/v1/residuos-envases` | `RF-17`, `RF-29`, `RF-33` | `admin_productor`, `tecnico_agronomo`, `operario_campo` (CR plagas/residuos) | Congelado (S4/S5) |
| `API-013` | **`POST /api/v1/aplicaciones-sanitarias`** (transacción EPP + FIFO + SHA-256) | `RF-12`, `RN-03` | `admin_productor`, `tecnico_agronomo`, `operario_campo` (EPP obligatorio) | Congelado (S5) |
| `API-014` | `GET /api/v1/libro-ica` · `POST /api/v1/libro-ica/verificar` · `POST /api/v1/libro-ica/correcciones` | `RF-12`, `RNF-06` | `admin_productor`, `tecnico_agronomo` | Congelado (S5) |
| `API-015` | **`POST /api/v1/libro-ica/reporte`** (PDF con **`pdfkit`** + CSV) | `RF-32` | `admin_productor`, `tecnico_agronomo` | Congelado (S5) |
| `API-016` | `GET/POST/PATCH /api/v1/iot/dispositivos` · `POST /api/v1/iot/dispositivos/:id/rotar-clave` · `GET/POST/PATCH /api/v1/iot/umbrales` | `RF-22`, `RF-34`, `RF-35` | `admin_productor` (CRUD), `tecnico_agronomo` (RU calibración/umbrales) | Congelado (S6) |
| `API-017` | **`GET /api/v1/iot/configuracion?dispositivo_id=...`** | `RF-20`, `RF-22`, `RNF-15` | **`nodo_iot_system` (`X-Device-Key`)** | Congelado (S6) |
| `API-018` | **`POST /api/v1/iot/telemetria`** (lote idempotente `lecturaId`) | `RF-07/08/09/23/24/25`, `RNF-18` | **`nodo_iot_system` (`X-Device-Key`)** | Congelado (S6) |
| `API-019` | `GET /api/v1/alertas` · `PATCH /api/v1/alertas/:id/leer` · `GET /api/v1/calendario` · `GET /api/v1/dashboard/resumen` | `RF-11`, `RF-39`, `RN-06` | Usuarios autenticados del predio | **Dashboard Etapa 1 / Alertas S0** |

---

## 3. Fichas Detalladas de Contratos Críticos

### `API-001` — `GET /api/v1/health` (y alias `GET /api/health`)
- **Propósito:** Healthcheck público para verificar conectividad con PostgreSQL (`SELECT 1`) y estado del servicio `dev`/`prod`.
- **Respuesta `200 OK`:**
  ```json
  { "ok": true, "data": { "status": "healthy", "db": "connected", "engine": "postgresql", "ts": "2026-12-14T00:00:00.000Z" } }
  ```
- **Error `503 Service Unavailable`:** `{ "ok": false, "error": { "code": "DB_UNAVAILABLE", "message": "Base de datos PostgreSQL temporalmente no disponible." } }`.

---

### `API-008` — `POST /api/v1/cosechas/:id/autorizar-despacho` (`RF-06` + `RF-26`)
Unifica en una única transacción PostgreSQL los dos bloqueos de salida de cosecha.

- **Request:**
  ```json
  {
    "p_cosecha_id": "a1b2c3d4-0000-4000-8000-000000000010",
    "p_fecha_despacho": "2026-12-05"
  }
  ```
- **Validaciones en orden estricto:**
  1. Verifica existencia y pertenencia multi-predio (`404`/`403`).
  2. **Carencia (`RF-26`):** Consulta `max(fecha_liberacion_carencia)` de `aplicaciones_sanitarias` del ciclo. Si `p_fecha_despacho <= fecha_liberacion_carencia`, rechaza con código **`CARENCIA_ACTIVA`** (mapeado a HTTP `409`).
  3. **Madurez (`RF-06`):** Verifica `cosechas.grado_madurez` frente a `especies_variedades.clasificacion_climaterica`:
     - Si `grado_madurez = 'inmaduro'` → rechaza con **`MADUREZ_NO_APTA`** (`409`).
     - Si `clasificacion_climaterica = 'no_climaterico'` (ej. Pimentón) y `grado_madurez = 'verde_fisiologico'` → rechaza con **`MADUREZ_NO_APTA`** (`409`).
  4. Marca `cosechas.despacho_autorizado = true`, `autorizado_en = now()` y registra auditoría.
- **Respuesta `200 OK`:**
  ```json
  {
    "ok": true,
    "data": {
      "cosecha_id": "a1b2c3d4-0000-4000-8000-000000000010",
      "autorizado": true,
      "clasificacion_climaterica": "no_climaterico",
      "grado_madurez": "maduro_consumo",
      "fecha_liberacion_carencia": "2026-12-01"
    }
  }
  ```

---

### `API-013` — `POST /api/v1/aplicaciones-sanitarias` (`RF-12`, `RF-15`, `RF-16`, `RF-28`)
- **Request:**
  ```json
  {
    "p_ciclo_id": "uuid",
    "p_insumo_id": "uuid",
    "p_operario_id": "uuid",
    "p_fecha_aplicacion": "2026-11-30",
    "p_cantidad_si": 1.25,
    "p_blanco_biologico": "Trips (Frankliniella occidentalis)"
  }
  ```
- **Errores de negocio (`409 Conflict`):**
  - `EPP_VENCIDO` — El operario asignado (independiente de su rol) no tiene kit EPP vigente a `p_fecha_aplicacion`.
  - `INSUMO_VENCIDO` — Todos los lotes con existencias de ese insumo están vencidos.
  - `STOCK_INSUFICIENTE` — La suma de lotes vigentes es menor a `p_cantidad_si`.
- **Respuesta `201`:** retorna `aplicacion_id`, `fecha_liberacion_carencia`, `libro_ica_id` y `hash_actual` SHA-256.

---

### `API-014` — `POST /api/v1/libro-ica/verificar` (`RNF-06`)
- **Request:** `{ "p_unidad_id": "uuid" }`
- **Proceso:** Recorre ordenadamente por `id ASC` todos los asientos de `libro_oficial_ica` de la unidad, recalcula `SHA-256(payload_canonico::text || hash_anterior)` y compara contra `hash_actual`.
- **Respuesta `200 OK`:**
  ```json
  {
    "ok": true,
    "data": {
      "unidad_id": "uuid",
      "total_asientos": 14,
      "cadena_valida": true,
      "primer_asiento_alterado_id": null,
      "verificado_en": "2026-11-30T20:15:00.000Z"
    }
  }
  ```

---

### `API-015` — `POST /api/v1/libro-ica/reporte` (`RF-32`, Node + `pdfkit`)
- **Autenticación:** Bearer JWT (`admin_productor` o `tecnico_agronomo` con acceso al predio).
- **Schema Zod Request:**
  ```json
  {
    "predio_id": "uuid",
    "fecha_desde": "2026-01-01",
    "fecha_hasta": "2026-11-30",
    "formato": "pdf"
  }
  ```
  *(Valores válidos de `formato`: `"pdf"` generado con **`pdfkit`** en Node o `"csv"` complementario.)*
- **Respuesta `200 OK` (`formato: "pdf"`):**
  - `Content-Type: application/pdf`
  - `Content-Disposition: attachment; filename="reporte-ica-<predio>-<desde>-<hasta>.pdf"`
  - Cabecera `X-ICA-Chain-Valid: true|false` y `X-Report-SHA256: <hash>`.
  - Contenido mínimo: identificación del predio, tabla de aplicaciones con registro ICA/PC, estado EPP, disposición triple lavado, análisis de agua, cosechas autorizadas y bloque de verificación de cadena SHA-256.

---

### `API-017` — `GET /api/v1/iot/configuracion` (Polling del Nodo IoT)
- **Autenticación obligatoria:** Header `X-Device-Key: <clave-secreta-dispositivo>`.
- **Query Params:** `?dispositivo_id=<uuid>`.
- **Validaciones de seguridad:**
  - Sin header `X-Device-Key` o clave desconocida → **`401 Unauthorized`** (`DEVICE_AUTH_REQUIRED` / `DEVICE_KEY_INVALID`).
  - Clave válida pero perteneciente a otro `dispositivo_id` → **`403 Forbidden`** (`DEVICE_FORBIDDEN`).
- **Respuesta `200 OK`:**
  ```json
  {
    "ok": true,
    "data": {
      "dispositivo_id": "uuid",
      "unidad_id": "uuid",
      "tipo_explotacion": "hortalizas",
      "firmware_version": "1.2.0",
      "sensores": [
        { "sensor_id": "uuid", "variable": "humedad_suelo_pct", "factor_calibracion": 1.0, "offset_calibracion": 0.0 }
      ],
      "umbrales": [
        { "variable": "humedad_suelo_pct", "valor_minimo": 40, "valor_maximo": 70, "valor_objetivo_cierre": 70, "ventana_sostenida_min": 0 }
      ],
      "geofence": { "latitud_base": 6.5551, "longitud_base": -73.1336, "radio_geofence_m": 50 }
    }
  }
  ```

---

### `API-018` — `POST /api/v1/iot/telemetria` (Ingesta por Lotes Idempotente)
- **Autenticación obligatoria:** Header `X-Device-Key` (mismas reglas `401`/`403` de `API-017`).
- **Schema Zod Request (Payload compacto `RNF-14`):**
  ```json
  {
    "dispositivo_id": "uuid",
    "lecturas": [
      {
        "lecturaId": "550e8400-e29b-41d4-a716-446655440000",
        "sensor_id": "uuid",
        "fecha_lectura": "2026-11-30T19:30:00Z",
        "valor_si": 36.5,
        "latitud": 6.5551,
        "longitud": -73.1336,
        "cola_offline": true
      }
    ],
    "eventos_actuacion": [
      {
        "actuador_id": "uuid",
        "ciclo_id": "uuid",
        "fecha_inicio": "2026-11-30T19:30:05Z",
        "fecha_fin": "2026-11-30T19:42:05Z",
        "origen": "autonomo_local"
      }
    ]
  }
  ```
- **Reglas ejecutadas *on-ingest*:**
  1. `ON CONFLICT (lectura_id) DO NOTHING`: garantiza idempotencia total (`RNF-18`).
  2. Actualiza `telemetria_resumenes_diarios` (`t_min`, `t_max`, `t_prom`, `gdd_dia` → recalcula `ciclos_productivos.fecha_cosecha_estimada` `RF-18`).
  3. Evalúa detección de fugas (`RF-23`: `caudal_agua_l_min > 0` con electroválvula cerrada → alerta crítica), choque térmico (`RF-24`: `temperatura_c > umbral_max` → alerta crítica), estrés apícola (`RF-09`: `frecuencia_hz > 300` sostenido `> 10 min` → alerta crítica) y geofencing Haversine (`RF-25`: distancia `> radio_geofence_m` → alerta crítica).
  4. Persiste `eventos_actuacion` disparando el cálculo `NUMERIC` de `volumen_m3`, `energia_kwh` y `costo_operativo_cop`.
- **Respuesta `200 OK`:**
  ```json
  {
    "ok": true,
    "data": {
      "insertadas": 1,
      "duplicadas_ignoradas": 0,
      "eventos_guardados": 1,
      "alertas_generadas": 0
    }
  }
  ```

---

## 4. Estrategia de Mocks para Desarrollo Paralelo en Frontend

1. **Cliente único (`frontend/src/services/api.js`):** Encapsula todas las llamadas `fetch` a `/api/v1/*` devolviendo siempre `{ ok, data, error }` con timeout (`AbortController`, `15 s`) y refresco automático de sesión (`401` → `POST /api/v1/auth/refresh` o limpieza + `/login`). **Cero dependencias de `@supabase/supabase-js`.**
2. **Mocks deterministas (MSW / `mocks/handlers.js`):** Solo activos en pruebas Vitest o cuando `VITE_USE_MOCKS=true` en desarrollo aislado de UI (nunca como fallback silencioso ante errores reales de red). Cada handler provee 5 escenarios:
   - `200` con dataset paginado.
   - `200` vacío (`[]`) para verificar estado `Empty`.
   - `409` / `422` con código de negocio (`CARENCIA_ACTIVA`, `EPP_VENCIDO`, `INSUMO_VENCIDO`).
   - `403` para verificar bloqueo RBAC.
   - `500` / timeout para verificar estado `Error` con botón `Reintentar`.

---

## 5. Control de Cambios de Contrato (*Contract Change Control*)

- **Cambios compatibles** (nuevo campo opcional en respuesta o nuevo filtro opcional): actualizar `docs/api.md` en el mismo PR y notificar al equipo.
- **Cambios disruptivos** (renombrar/eliminar campo, alterar tipo de dato, cambiar código `error.code` o firma RPC): abrir PR dedicado con etiqueta `contract-change` antes de modificar código, requiriendo aprobación conjunta de datos, servicios, frontend y QA.
