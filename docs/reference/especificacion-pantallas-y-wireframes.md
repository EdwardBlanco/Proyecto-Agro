# Especificación de Pantallas, Navegación y Wireframes (`docs/design/especificacion-pantallas-y-wireframes.md`)

- **Versión:** `1.0 (Release 1)` | **Fecha:** `2026-11-30`
- **Framework UI:** Vue 3 (Composition API) + Quasar Framework 2 + Pinia 3 + Leaflet/OpenStreetMap
- **Estándares de Diseño Obligatorios (`RNF-01`, `RNF-08`, `RNF-12`):**
  - **Paleta institucional:** Primario oscuro `#123D29`, Primario acción `#2E7D32`, Fondo sólido alto contraste `#F4F6F4` / `#FFFFFF` (cero transparencias sobre texto bajo luz solar).
  - **Semáforo `RN-06`:** Verde `#2E7D32` (Labores/Siembras), Amarillo `#F9A825` (Carencia activa con texto oscuro `#1A1A1A`), Rojo `#D32F2F` (Alertas críticas IoT / Cosechas inminentes / Bloqueos).
  - **Responsividad (`RNF-08`):** Operable desde `320 px` (`4"` móvil rural) hasta escritorio `>= 1440 px`. Tamaño mínimo de fuente `12 px` (cuerpo `14 px+`), botones táctiles mínimo `44 × 44 px` en vista móvil y botón de cierre de sesión siempre accesible.
  - **Nota sobre mockups HTML:** Los mockups HTML interactivos de alta fidelidad por pantalla se generarán en una fase visual dedicada alineada 1:1 a las especificaciones y contratos aquí definidos.

---

## 1. Inventario de Pantallas (`SCR-001` a `SCR-014`) y Matriz Vista ↔ Contrato

| ID | Ruta URL | Nombre | Roles Permitidos | Historias (`HU-xxx`) | Contratos (`docs/api.md`) | Prioridad |
|---|---|---|---|---|---|---|
| `SCR-001` | `/login` | Inicio de sesión | Público | `HU-001` | Supabase Auth (`signInWithPassword`) | `P0` |
| `SCR-002` | `/dashboard` | Panel Gerencial y Clima | `admin_productor`, `tecnico_agronomo` | `HU-003`, `HU-007` | `API-003`, `API-010` *(solo admin)*, `API-019`, Open-Meteo | `P0` |
| `SCR-003` | `/operario` | Mi Jornada Operativa (Móvil `4"`) | `operario_campo` | `HU-011`, `HU-012`, `HU-013` | `API-006`, `API-007`, `API-011`, `API-012`, `API-019` | `P0` |
| `SCR-004` | `/predios` | Predios, Unidades y Mapa Leaflet | `admin_productor` (CRUD), otros (R) | `HU-004`, `HU-005` | `API-003`, `API-004` | `P0` |
| `SCR-005` | `/usuarios` | Usuarios, Roles y Multi-predio | `admin_productor` | `HU-002` | `API-002`, `API-003` | `P0` |
| `SCR-006` | `/catalogos` | Catálogos Cerrados y Unidades SI | `admin_productor`, `tecnico_agronomo` (CRUD); operario (R) | `HU-006` | `API-004` | `P0` |
| `SCR-007` | `/ciclos` | Ciclos, Densidad, Fenología y GDD | `admin_productor`, `tecnico_agronomo` (CRUD); operario (R) | `HU-008`, `HU-009`, `HU-010` | `API-005`, `API-004` | `P0` |
| `SCR-008` | `/labores` | Labores Culturales Híbridas | `admin_productor`, `tecnico_agronomo`, `operario_campo` | `HU-011` | `API-006`, `API-004` | `P0` |
| `SCR-009` | `/cosechas-ventas` | Cosechas, Despacho, Clientes y Ventas | Cosechas: 3 roles · Despacho: admin/técnico · Clientes/Ventas: **solo `admin_productor`** | `HU-013`, `HU-014`, `HU-015` | `API-007`, `API-008`, `API-009` | `P0` |
| `SCR-010` | `/finanzas` | Rentabilidad, Margen y Punto Equilibrio | **Exclusivo `admin_productor`** | `HU-016` | `API-010` | `P0` |
| `SCR-011` | `/inventario-epp` | Insumos FIFO, EPP, Plagas y Agua | `admin_productor`, `tecnico_agronomo`; operario (R inventario/propio EPP, C plagas) | `HU-017`, `HU-018`, `HU-019`, `HU-020` | `API-011`, `API-012` | `P0` |
| `SCR-012` | `/libro-ica` | Aplicaciones, Residuos, Libro SHA-256 y PDF | `admin_productor`, `tecnico_agronomo`; operario (C aplicaciones/residuos) | `HU-021`, `HU-022`, `HU-023`, `HU-024` | `API-013`, `API-014`, `API-015` | `P0` |
| `SCR-013` | `/telemetria` | Dispositivos, Umbrales, Gráficas IoT y Geofencing | `admin_productor` (CRUD), `tecnico_agronomo` (RU config), operario (R) | `HU-025`, `HU-026`, `HU-027` | `API-016`, `API-019` | `P0` |
| `SCR-014` | `/calendario` y `/notifications` | Calendario Semafórico y Bandeja Alertas | Todos los roles autenticados | `HU-028` | `API-019`, `API-011` | `P0` |

---

## 2. Mapa de Navegación y Guards por Rol

```mermaid
flowchart TD
    LOGIN["/login (SCR-001)"] -->|admin_productor| ADM_NAV["Sidebar Completo:\nDashboard · Predios · Usuarios · Catálogos\nCiclos · Labores · Cosechas/Ventas · Finanzas\nInventario/EPP · Libro ICA · Telemetría\nCalendario · Alertas"]
    LOGIN -->|tecnico_agronomo| TEC_NAV["Sidebar Técnico (Sin Usuarios/Ventas/Finanzas):\nDashboard · Predios (R) · Catálogos\nCiclos · Labores · Cosechas/Despacho\nInventario/EPP · Libro ICA · Telemetría\nCalendario · Alertas"]
    LOGIN -->|operario_campo| OPE_NAV["Barra Inferior Móvil 4 pulg (Sin Finanzas):\nMi Jornada (/operario) · Labores/Offline\nCosecha kg · Aplicaciones/EPP · Calendario · Alertas"]
```

- **Guard de sesión (`401`):** Cualquier ruta privada sin sesión activa o tras expiración de token redirige a `/login?redirect=<ruta_actual>` con notificación en español.
- **Guard de rol (`403`):** Si un `operario_campo` o `tecnico_agronomo` escribe manualmente `/finanzas` o `/usuarios`, el router renderiza el componente estándar `UnauthorizedState (403)` con botón `Volver al inicio`.

---

## 3. Estándar Obligatorio de los 6 Estados UI en Quasar 2

Todas las pantallas `SCR-002..SCR-014` deben implementar los 6 estados mediante componentes reutilizables (`UiStateWrapper.vue`):

| # | Estado UI | Cuándo Ocurre | Implementación Quasar 2 Obligatoria | Acción Disponible |
|---|---|---|---|---|
| **1** | **Loading** | Carga inicial, cambio de predio o envío de formulario | `<q-skeleton>` con altura estable de cards/tabla y `:loading="submitting"` / `:disable="submitting"` en botones (anti doble clic) | Esperar sin bloquear navegación |
| **2** | **Empty** | `data.length === 0` sin error | Tarjeta centrada con icono, título claro diferenciando *"Sin registros aún"* vs *"Sin coincidencias para el filtro"* | Botón `Limpiar filtros` o `+ Crear` (solo si el rol tiene permiso) |
| **3** | **Error** | HTTP `5xx`, error Supabase o timeout (`15 s`) | `<q-banner class="bg-negative text-white">` con mensaje en español y `error.code` (jamás sustituye por datos mock) | Botón `Reintentar` |
| **4** | **Partial / Stale-Offline** | Sin conexión rural (`navigator.onLine === false`) o fallo de Open-Meteo | `<q-banner class="bg-warning text-dark">` mostrando *"Modo sin conexión: N registros en cola local"* o *"Clima Open-Meteo no disponible"* | Botón `Sincronizar ahora` / `Reintentar clima` |
| **5** | **Unauthorized (`403`)** | Rol sin permiso para vista o acción | Bloque sólido con icono de candado y mensaje `"No tienes permisos para acceder a este módulo"` | Botón `Volver a mi inicio` |
| **6** | **Session Expired (`401`)** | JWT vencido o sesión revocada | `$q.notify` informativo + redirección a `/login?redirect=...` limpiando stores de memoria | Reingresar conservando destino |

---

## 4. Wireframes Estructurales (ASCII) de Pantallas Clave

### `SCR-002` — Panel Gerencial (`/dashboard`)
```text
+-----------------------------------------------------------------------------+
| [SENAagro] Predio: [Finca San Martín v]  [Campana (3)] [Perfil] [Salir]     |
+----------------+------------------------------------------------------------+
| Dashboard      | RESUMEN OPERATIVO — America/Bogota (30/11/2026 15:40)      |
| Predios/Mapa   | +------------+ +------------+ +------------+ +-----------+ |
| Usuarios*      | | Ciclos     | | Alertas    | | En Carencia| | Clima*    | |
| Catálogos      | | Activos: 4 | | Rojas: 2   | | Lotes: 1   | | 23°C 65%  | |
| Ciclos         | +------------+ +------------+ +------------+ | OpenMeteo | |
| Labores        |                                              +-----------+ |
| Cosecha/Ventas | [Solo admin_productor: KPI Margen Neto COP | Eq. COP/kg]   |
| Finanzas*      |------------------------------------------------------------|
| Inventario/EPP | ALERTAS RECIENTES (Top 5)          | PRÓXIMAS COSECHAS     |
| Libro ICA      | [ROJO] Fuga riego Lote P1 - 14:20  | Lote P1: 08/12/2026   |
| Telemetría     | [AMAR] Insumo X vence en 12 días   | Sala O1: 04/12/2026   |
| Calendario     | [Ver todas en /notifications ->]   | [Ir a /calendario ->] |
+----------------+------------------------------------------------------------+
```

### `SCR-003` — Mi Jornada Operativa Móvil `4"` (`/operario`, `320 px`)
```text
+------------------------------+
| SENAagro · Operario  [Salir] |
| [!] En línea | Cola: 0 pend. |
+------------------------------+
| TAREAS DE HOY (30/11/2026)   |
| +--------------------------+ |
| | [VERDE] Tutorado Lote P1 | |
| | [Registrar labor]        | |
| +--------------------------+ |
| | [AMARILLO] Lote P2       | |
| | CARENCIA hasta 05/12     | |
| +--------------------------+ |
| ACCIONES RÁPIDAS (44px min)  |
| [ + Registrar Labor        ] |
| [ + Pesar Cosecha (kg)     ] |
| [ + Reportar Plaga         ] |
| [ Mi Kit EPP: Vigente ✓    ] |
+------------------------------+
| [Jornada] [Calend.] [Alertas]|
+------------------------------+
```

### `SCR-004` — Predios, Unidades Multisector y Mapa Leaflet (`/predios`)
```text
+-----------------------------------------------------------------------------+
| Predios y Unidades Productivas     Unidad vista: [m2 / ha / fanegada v]     |
|                                    [+ Nuevo Predio] [+ Nueva Unidad]        |
+------------------------------------+----------------------------------------+
| LISTA DE UNIDADES (Predio Activo)  | MAPA INTERACTIVO (Leaflet + OSM)       |
| Filtro sector: [Todos v]           | +------------------------------------+ |
| ---------------------------------- | |  [+][-]            [Capa OSM]      | |
| • Lote P1 | hortalizas | 2.500 m2  | |        (P1) Pimentón               | |
| • Sala O1 | hongos     | 120 m3    | |                 (O1) Orellanas     | |
| • Api A1  | apicultura | 12 colm.  | |   (C1) Café Colombia (1 ha)        | |
| • Lote C1 | perennes   | 10.000 m2 | |        ((A1)) Apiario (r=50m)      | |
|                                    | |  Clic en mapa asigna lat/lng       | |
| [Ver ciclos] [Editar]              | +------------------------------------+ |
+------------------------------------+----------------------------------------+
```

### `SCR-009` — Cosechas, Despacho Unificado (`RF-06+26`) y Ventas (`/cosechas-ventas`)
```text
+-----------------------------------------------------------------------------+
| Cosechas, Despacho y Comercialización      [+ Registrar Pesaje Cosecha]     |
| Tabs: [ 1. Cosechas y Despacho ]  [ 2. Ventas* ]  [ 3. Clientes* ]          |
|       (*Solo visibles para admin_productor — RNF-13)                        |
+-----------------------------------------------------------------------------+
| Lote Cosecha | Ciclo   | Fecha      | Peso kg | Madurez   | Estado Despacho |
| COS-2026-01  | Lote P1 | 30/11/2026 | 420 kg  | Maduro    | [Autorizar]     |
| COS-2026-02  | Lote P2 | 30/11/2026 | 180 kg  | Inmaduro  | [BLOQUEADO RF06]|
| COS-2026-03  | Lote C1 | 28/11/2026 | 1875 kg | Maduro    | [AUTORIZADO ✓]  |
|                                                           | -> [Vender*]    |
+-----------------------------------------------------------------------------+
| Modal Autorizar Despacho -> RPC autorizar_despacho:                         |
|  - Si CARENCIA_ACTIVA: Banner rojo "Bloqueado hasta DD/MM/AAAA (RF-26)"     |
|  - Si MADUREZ_NO_APTA: Banner rojo "Madurez no apta para especie (RF-06)"   |
+-----------------------------------------------------------------------------+
```

### `SCR-012` — Libro Oficial ICA Inmutable y Reporte PDF (`/libro-ica`)
```text
+-----------------------------------------------------------------------------+
| Libro Oficial ICA (Solo Inserción)    [+ Nueva Aplicación] [+ Triple Lav.]  |
| Filtro Unidad: [Lote P1 v] Rango: [01/11/2026 - 30/11/2026]                 |
| [Verificar Cadena SHA-256]  [Descargar PDF Oficial ICA]  [Exportar CSV]     |
+-----------------------------------------------------------------------------+
| [SELLO VERDE ✓] Cadena SHA-256 íntegra (14 asientos verificados en BD)      |
| (Si falla -> [SELLO ROJO ✗] Alteración detectada en asiento #ID)            |
+-----------------------------------------------------------------------------+
| #  | Fecha (COT) | Tipo       | Insumo / ICA | Operario/EPP | Carencia |Hash|
| 14 | 25/11/2026  | Aplicación | Reg ICA-4421 | J.Pérez (OK) | 05/12/26 |9f3a|
| 13 | 25/11/2026  | Envases    | Triple Lav ✓ | 3 envases    | CampoL.  |4b1c|
| (Sin botones Editar/Eliminar — Acción permitida: [+ Nota Correctiva])       |
+-----------------------------------------------------------------------------+
```

### `SCR-013` — Telemetría IoT, Umbrales y Geofencing (`/telemetria`)
```text
+-----------------------------------------------------------------------------+
| Telemetría Agrotrónica y Dispositivos   [+ Dispositivo*] [Config. Umbrales] |
| Unidad: [Todas v]  Sector: [hortalizas / hongos / apicultura v]             |
| Tabs: [ 1. Monitoreo y Gráficas ] [ 2. Dispositivos/Sensores ] [ 3. Mapa ]  |
+-----------------------------------------------------------------------------+
| +------------------------+ +------------------------+ +-------------------+ |
| | Lote P1 (Humedad %)    | | Sala O1 (Temp / HR)    | | Apiario A1 (Hz)   | |
| | 44.2 % [OK]            | | 22.1°C / 84% HR [OK]   | | 210 Hz · GPS OK   | |
| | Umbral: <40% -> 70%    | | Ópt: 18-24°C / 80-90%  | | Radio: 50 m       | |
| | Válvula: Cerrada       | | Extractor: Apagado     | | [Ver Mapa Leaflet]| |
| +------------------------+ +------------------------+ +-------------------+ |
| Gráfica serie temporal (resúmenes diarios + lecturas) · Costo IoT* (COP)    |
+-----------------------------------------------------------------------------+
```

### `SCR-014` — Calendario Semafórico (`RN-06`) y Bandeja `/notifications`
```text
+-----------------------------------------------------------------------------+
| Calendario Semafórico (Noviembre 2026 · COT)    [Ver Bandeja Alertas (3)]   |
| Leyenda: [■ #2E7D32 Labores] [■ #F9A825 Carencia] [■ #D32F2F Crítico/Cos.]  |
+------------------------------------+----------------------------------------+
|  Lu  Ma  Mi  Ju  Vi  Sa  Do        | BANDEJA DE ALERTAS (/notifications)    |
|  ...                     01        | Filtro: [No leídas v] [Severidad v]    |
|  02  03  04 [05V]06  07  08        | -------------------------------------- |
|  09  10 [11A][12A][13A] 14 15      | [ROJO] Fuga detectada Lote P1 (14:20)  |
|  16  17  18 [19V]20  21  22        |        [Ir a Telemetría] [Marcar leída]|
|  23  24 [25A][26A][27R] 28 29      | [AMAR] Insumo vence en 12 d (Lote #88) |
| [30R]                              |        [Ir a Inventario] [Marcar leída]|
+------------------------------------+----------------------------------------+
```
