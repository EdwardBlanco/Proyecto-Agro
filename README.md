# SENAagro — Plataforma Integral de Gestión Agropecuaria, Trazabilidad BPA y Agrotrónica

**SENAagro** es una solución tecnológica de gestión agropecuaria proactiva diseñada para productores rurales de **San Gil, Socorro y el departamento de Santander (Colombia)**. El sistema articula planificación fenológica, monitoreo agrotrónico (IoT), cumplimiento normativo de **Buenas Prácticas Agrícolas (BPA) del ICA** y control de rentabilidad financiera por unidad productiva.

> **Proyecto de Grado — Programa Tecnología en Análisis y Desarrollo de Software (ADSO)**  
> **Centro de Formación:** SENA — Centro Agroturístico San Gil, Santander | **Ficha:** `3230935`  
> **Línea Base Documental:** `SRS v2.2`

---

## 1. Problema que resuelve y Alcance Multisectorial

El productor agropecuario tradicional suele llevar registros en papel o de forma aislada, lo que dificulta el cálculo real de costos por ciclo, expone los cultivos a incumplimientos sanitarios (cosechas antes de cumplir periodos de carencia) y retrasa la respuesta ante anomalías climáticas o de manejo.

**SENAagro** transforma la operación del campo en gestión basada en datos con soporte nativo para tres líneas productivas estratégicas de Santander:

| Sector Productivo | Línea Base | Enfoque Operativo y Agrotrónico |
| :--- | :--- | :--- |
| **Hortalizas** | Pimentón | Planificación de densidad de siembra, cálculo de Grados Día de Desarrollo (GDD) y automatización de riego por umbral de humedad volumétrica del suelo (`< 40%` apertura / `70%` cierre) con detección de fugas. |
| **Hongos Comestibles** | Orellanas (*Pleurotus ostreatus*) | Trazabilidad de pasteurización de sustratos (`65 °C – 80 °C`), control microclimático en salas de fructificación (`18 °C – 24 °C`, `80% – 90% HR`) y prevención de choque térmico. |
| **Apicultura** | *Apis mellifera* | Monitoreo acústico de colmenas (frecuencia en `Hz` e intensidad en `dB`), control térmico y geocercas GPS (*Geofencing* a `50 m`) para alertas tempranas de estrés, enjambrazón o robo. |

---

## 2. Reglas de Negocio Críticas y Cumplimiento Normativo (ICA / BPA)

La lógica crítica del sistema no depende únicamente de validaciones visuales en el navegador; está blindada directamente en la base de datos mediante **Triggers PL/pgSQL** y **Row Level Security (RLS)**:

1. **Bloqueo Duro por Periodo de Carencia (`RF-26`):** Al registrar una aplicación sanitaria, el sistema calcula `fecha_liberacion_carencia = fecha_aplicacion + periodo_carencia_dias`. Cualquier intento de registrar cosecha o despacho antes de esa fecha es rechazado a nivel de base de datos (`trg_bloquear_cosecha_en_carencia`).
2. **Validación Obligatoria de EPP y Descuento de Stock (`RF-12`, `RF-28`):** Impide registrar aplicaciones agroquímicas si el operario asignado tiene su kit de Elementos de Protección Personal vencido y descuenta automáticamente el inventario en `catalogo_insumos` (`trg_validar_epp_antes_aplicacion`).
3. **Libro Oficial ICA Inmutable con Cadena SHA-256 (`RNF-06`):** Cada evento sanitario y de trazabilidad queda registrado en `libro_oficial_ica` enlazando su `hash_actual` con el `hash_anterior` (`trg_hash_inmutable_ica`), garantizando auditoría verificable sin requerir cuentas externas para inspectores del ICA (`RF-32`).
4. **Cálculo Automatizado del Margen de Contribución Neto (`RF-13`):** Consolida ingresos por ventas frente a costos de insumos, mano de obra y consumo hídrico/energético derivado de los actuadores IoT (`trg_calcular_costo_actuador`), ocultando toda información financiera a perfiles operativos.
5. **Calendario Semafórico Reactivo (`RF-11`):** Codificación estricta en **Verde** (`#2E7D32` labores y siembras), **Amarillo** (`#F9A825` periodos de carencia activos) y **Rojo** (`#D32F2F` alertas críticas IoT o ventanas de cosecha).

---

## 3. Arquitectura Tecnológica y Modelo de Datos

A partir de la revisión **v2.2**, la plataforma opera con arquitectura desacoplada **Frontend SPA/PWA + BaaS nativo** (eliminando servidores intermedios redundantes para reducir latencia en zonas rurales):

- **Frontend:** Vue 3 (Composition API) + Quasar Framework + Pinia (`pinia-plugin-persistedstate` + cola de sincronización local `offlineSync.js` para operación *offline-first* en campo), empaquetado con Vite 6 y certificado con Vitest.
- **Backend as a Service (BaaS) y Base de Datos:** PostgreSQL en **Supabase** en Tercera Forma Normal (3FN), conformado por **15 tablas físicas**, **1 vista relacional con `security_invoker = true`** (`vista_ciclos_predio`), **7 triggers PL/pgSQL** y políticas **RLS** en todas las tablas.
- **Capa Agrotrónica (Edge / IoT):** Microcontroladores ESP32 comunicados vía API REST HTTPS con almacenamiento local en memoria flash ante cortes de conectividad (`RF-20`).

### Matriz de Roles y Seguridad (`RBAC + RLS`)

| Rol Técnico | Alcance Operativo y Restricciones RLS |
| :--- | :--- |
| **`admin_productor`** | Crea predios en Santander quedando vinculado automáticamente como titular (`propietario_id`), gestiona personal y relevos (`usuarios_predios.activo`) exclusivamente sobre sus predios, configura tarifas (`COP/m³`, `COP/kWh`), consulta márgenes financieros y emite reportes oficiales ICA. |
| **`tecnico_agronomo`** | Parametriza catálogos, unidades productivas, ciclos fenológicos y labores técnicas en los predios asignados; prescribe aplicaciones sanitarias y gestiona calibraciones. **Sin acceso a márgenes financieros ni administración de cuentas.** |
| **`operario_campo`** | Accede a **"Mi Jornada Operativa"**: visualiza exclusivamente sus labores asignadas (`labores_select_por_rol`), registra el cierre de tareas (`estado = 'concluida'`) y observaciones técnicas (blindado por `trg_labor_before_update` para no alterar costos, horas ni fechas). **Sin acceso a costos ni precios.** |

---

## 4. Estructura del Repositorio

```text
Proyecto-Agro-develop/
├── docs/linea-base/                                # Documentación de grado y contratos SQL
│   ├── 01_srs_maestro_senaagro_v2_1.md             # Especificación de Requerimientos (SRS v2.2)
│   ├── 01_schema_tablas_v2_1.sql                   # DDL maestro de tablas base
│   ├── 02_rls_y_seed_santander.sql                 # Políticas RLS iniciales y datos semilla Santander
│   ├── 03_triggers_negocio_ica.sql                 # Triggers de Carencia, EPP, IoT y Hash SHA-256
│   ├── 04_ajustes_rbac_predios_santander.sql       # RLS multi-admin, DANE Santander, relevos y vista
│   ├── 04_manual_tecnico_despliegue.md             # Manual técnico, portabilidad y despliegue
│   └── 05_manual_usuario_roles.md                  # Manual operativo por perfil de usuario
└── frontend/                                       # Aplicación web Vue 3 + Quasar + Pinia
    ├── src/
    │   ├── components/                             # Componentes UI reutilizables (KPIs, badges, estados)
    │   ├── composables/                            # Lógica reactiva compartida
    │   ├── css/                                    # Variables Quasar y estilos institucionales
    │   ├── features/                               # Módulos por dominio (auth, calendar, dashboard,
    │   │                                           # finance, ica-book, iot, operator, records)
    │   ├── layouts/                                # Layout principal y navegación por rol
    │   ├── router/                                 # Rutas y guardias de autorización RBAC
    │   ├── services/                               # Cliente Supabase, reglas ICA, clima y tests Vitest
    │   └── stores/                                 # Estado global (auth.js, offlineSync.js)
    ├── package.json
    └── vite.config.js
```

---

## 5. Guía de Instalación y Despliegue

### 5.1. Configuración de Base de Datos (Supabase)
Para inicializar un entorno limpio en PostgreSQL / Supabase, ejecute los scripts de `docs/linea-base/` en el **SQL Editor** siguiendo este orden estricto:

1. `01_schema_tablas_v2_1.sql` — Creación de tablas base y llaves foráneas.
2. `02_rls_y_seed_santander.sql` — Habilitación de RLS y carga semilla inicial.
3. `03_triggers_negocio_ica.sql` — Reglas transaccionales ICA, EPP y cadena SHA-256.
4. `04_ajustes_rbac_predios_santander.sql` — Catálogo territorial DANE (Santander / San Gil), aislamiento multi-admin (`propietario_id`), relevos (`usuarios_predios`), cierre de labores por operario, vista `vista_ciclos_predio` y sincronización `auth.users` ↔ `perfiles_usuarios`.

### 5.2. Ejecución Local del Frontend
**Requisitos:** Node.js `20+` y `npm`.

1. Instalar dependencias:
   ```bash
   cd frontend
   npm ci
   ```
2. Crear el archivo `frontend/.env` con las credenciales de su proyecto Supabase:
   ```env
   VITE_APP_NAME=SENAagro
   VITE_SUPABASE_URL=[https://tu-proyecto.supabase.co](https://tu-proyecto.supabase.co)
   VITE_SUPABASE_ANON_KEY=tu_llave_publica_anon
   ```
3. Ejecutar pruebas unitarias, servidor de desarrollo o compilación de producción:
   ```bash
   npm test          # Ejecuta la suite de pruebas en Vitest
   npm run dev       # Inicia servidor local en http://localhost:5173
   npm run build     # Genera paquete optimizado en frontend/dist
   ```

---

## 6. Equipo Ejecutor

- **Juan Camilo López Rúa**
- **Johan Javier Galvis Buitrago**
- **María Fernanda González**
- **Andrea Carolina Silva Macías**
- **Edward de Jesús Valderrama**

**SENA — Centro Agroturístico San Gil, Santander** | Programa ADSO — Ficha `3230935` (2026)
