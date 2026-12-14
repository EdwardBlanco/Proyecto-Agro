# Modelo de Datos Relacional 3FN — PostgreSQL 15+ Estándar (`docs/reference/modelo-relacional-3fn.md`)

- **Motor:** PostgreSQL 15+ estándar conectado vía `DATABASE_URL` (`pg`, 0 % *vendor lock-in* — host inicial Supabase Postgres, 100 % portable a Neon, RDS, VPS o Docker; ver `ADR-021`).
- **Forma Normal:** Tercera Forma Normal (**3FN**) estricta, sin columnas duplicadas, sin `auth.users`/`auth.uid()` ni `DROP TABLE CASCADE`.
- **Migración núcleo ya implementada en Etapa 1:** `backend/db/migrations/001_nucleo_3fn_estandar.sql` (incluye `departamentos`, `municipios.es_por_defecto`, `perfiles_usuarios` con `password_hash`, `sesiones`, `predios` con `propietario_id` y SI `area_total_m2`, `unidades_productivas`, `usuarios_predios` con `activo`, `auditoria` y `alertas`).
- **Convenciones obligatorias:**
  - **Dinero y medidas:** `NUMERIC(14,2)` para montos `COP` y `NUMERIC(12,4)` para cantidades SI (`m²`, `m³`, `kg`, `L`). **Prohibido `FLOAT`/`DOUBLE PRECISION`** en montos o acumulados.
  - **Fechas y horas:** `timestamptz` en **UTC** para eventos y `date` para fechas agronómicas calendario generadas en `America/Bogota`.
  - **Identificadores:** `uuid` (`gen_random_uuid()`) en entidades maestras/transaccionales y `bigint generated always as identity` en series de tiempo, auditoría y libro inmutable.
  - **Índices:** todas las llaves foráneas llevan índice explícito (`CREATE INDEX IF NOT EXISTS`).
  - **Cero nombres de cultivo en código (`RNF-20`):** toda regla diferenciada usa el discriminador `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`).

---

## 1. Diagrama Entidad-Relación Consolidado (27 Tablas 3FN Estándar + 2 Vistas)

```mermaid
erDiagram
    departamentos {
        bigint id PK
        text codigo_dane UK
        text nombre UK
    }
    municipios {
        bigint id PK
        bigint departamento_id FK
        text codigo_dane UK
        text nombre
        boolean es_por_defecto
    }
    perfiles_usuarios {
        uuid id PK
        text nombre_completo
        text correo UK
        text password_hash
        text rol
        date fecha_vencimiento_epp
        boolean activo
        timestamptz creado_en
    }
    sesiones {
        uuid id PK
        uuid usuario_id FK
        text refresh_token_hash UK
        timestamptz expira_en
        timestamptz revocado_en
    }
    predios {
        uuid id PK
        text codigo_ica
        text nombre
        bigint departamento_id FK
        bigint municipio_id FK
        text departamento
        text municipio
        numeric area_total_m2
        numeric latitud
        numeric longitud
        numeric tarifa_m3_agua_cop
        numeric tarifa_kwh_cop
        uuid propietario_id FK
        boolean activo
    }
    usuarios_predios {
        uuid id PK
        uuid usuario_id FK
        uuid predio_id FK
        boolean activo
        timestamptz asignado_en
        timestamptz desactivado_en
    }
    auditoria {
        bigserial id PK
        uuid predio_id FK
        uuid usuario_id FK
        varchar tabla_afectada
        varchar accion
        text registro_id
        jsonb detalle_json
        timestamptz created_at
    }
    unidades_conversion {
        varchar codigo PK
        varchar nombre
        varchar magnitud
        varchar unidad_si_destino
        numeric factor_a_si
        boolean activo
    }
    especies_variedades {
        uuid id PK
        varchar codigo UK
        varchar nombre
        varchar variedad
        varchar tipo_explotacion
        varchar clasificacion_climaterica
        numeric dist_planta_m
        numeric dist_surco_m
        numeric factor_carga_m3
        numeric t_base_c
        numeric gdd_objetivo
        int dias_madurez_min
        int dias_madurez_max
        text fuente_tecnica
    }
    etapas_fenologicas {
        uuid id PK
        uuid especie_id FK
        int orden
        varchar nombre_etapa
        int duracion_dias
        numeric gdd_etapa
    }
    catalogo_labores {
        varchar codigo PK
        varchar nombre
        varchar tipo_explotacion
        boolean requiere_epp
        boolean activo
    }
    catalogo_insumos {
        uuid id PK
        varchar codigo UK
        varchar nombre_comercial
        varchar ingrediente_activo
        varchar registro_ica UK
        varchar unidad_si
        int periodo_carencia_dias
        varchar categoria
    }
    unidades_productivas {
        uuid id PK
        uuid predio_id FK
        varchar codigo UK
        varchar nombre
        varchar tipo_explotacion
        numeric capacidad_valor_si
        varchar unidad_capacidad_si
        numeric latitud_base
        numeric longitud_base
        numeric radio_geofence_m
        varchar estado
    }
    ciclos_productivos {
        uuid id PK
        uuid unidad_id FK
        uuid especie_id FK
        varchar codigo_ciclo UK
        date fecha_inicio
        date fecha_cosecha_estimada
        numeric gdd_acumulados
        boolean es_multicosecha
        varchar estado
    }
    labores_culturales {
        uuid id PK
        uuid ciclo_id FK
        varchar labor_codigo FK
        uuid operario_id FK
        uuid client_uuid UK
        date fecha_labor
        varchar modalidad_pago
        numeric cantidad_labor
        numeric tarifa_unitaria_cop
        numeric costo_mano_obra_cop
    }
    cosechas {
        uuid id PK
        uuid ciclo_id FK
        uuid registrado_por FK
        varchar codigo_lote_cosecha UK
        date fecha_cosecha
        numeric cantidad_kg
        varchar calidad
        varchar grado_madurez
        boolean despacho_autorizado
        timestamptz autorizado_en
    }
    clientes {
        uuid id PK
        uuid predio_id FK
        varchar nombre_razon_social
        varchar documento_nit
        varchar telefono
        varchar destino_habitual
    }
    ventas {
        uuid id PK
        uuid cosecha_id FK
        uuid cliente_id FK
        uuid registrado_por FK
        date fecha_venta
        numeric cantidad_kg
        varchar unidad_comercial_codigo FK
        numeric precio_venta_kg_cop
        numeric ingreso_total_cop
    }
    inventario_lotes {
        uuid id PK
        uuid predio_id FK
        uuid insumo_id FK
        varchar numero_lote
        date fecha_ingreso
        date fecha_vencimiento
        numeric stock_inicial_si
        numeric stock_disponible_si
        numeric costo_unitario_si_cop
    }
    movimientos_inventario {
        bigserial id PK
        uuid lote_inventario_id FK
        uuid aplicacion_id FK
        varchar tipo_movimiento
        numeric cantidad_si
        numeric costo_total_cop
        timestamptz created_at
    }
    kits_epp {
        uuid id PK
        uuid predio_id FK
        uuid operario_id FK
        varchar codigo_kit UK
        date fecha_entrega
        date fecha_vencimiento
        varchar estado
    }
    aplicaciones_sanitarias {
        uuid id PK
        uuid ciclo_id FK
        uuid insumo_id FK
        uuid operario_id FK
        uuid kit_epp_id FK
        date fecha_aplicacion
        numeric cantidad_aplicada_si
        varchar blanco_biologico
        date fecha_liberacion_carencia
        numeric costo_insumo_cop
    }
    manejo_residuos_envases {
        uuid id PK
        uuid aplicacion_id FK
        boolean triple_lavado_ok
        boolean perforado_ok
        int cantidad_envases
        date fecha_entrega
        varchar centro_acopio
        varchar numero_certificado
    }
    incidencias_plagas {
        uuid id PK
        uuid ciclo_id FK
        uuid reportado_por FK
        uuid client_uuid UK
        date fecha_reporte
        varchar categoria
        varchar agente_causal
        varchar severidad
        boolean supera_umbral_economico
    }
    analisis_agua {
        uuid id PK
        uuid predio_id FK
        varchar fuente_hidrica
        date fecha_muestreo
        varchar laboratorio
        numeric ph
        numeric conductividad_ds_m
        numeric coliformes_ufc_100ml
        boolean apta_riego
        varchar numero_informe
    }
    libro_oficial_ica {
        bigserial id PK
        uuid predio_id FK
        uuid ciclo_id FK
        uuid unidad_id FK
        varchar tipo_evento
        uuid referencia_id
        bigint corrige_asiento_id FK
        jsonb payload_canonico
        text hash_anterior
        text hash_actual UK
        timestamptz created_at
    }
    dispositivos_iot {
        uuid id PK
        uuid unidad_id FK
        varchar codigo_dispositivo UK
        varchar modelo
        text api_key_hash UK
        varchar firmware_version
        varchar estado
        timestamptz ultimo_contacto_at
    }
    sensores {
        uuid id PK
        uuid dispositivo_id FK
        varchar variable
        varchar unidad_si
        numeric factor_calibracion
        numeric offset_calibracion
        varchar estado
    }
    umbrales {
        uuid id PK
        uuid unidad_id FK
        varchar variable
        numeric valor_minimo
        numeric valor_maximo
        numeric valor_objetivo_cierre
        int ventana_sostenida_min
        boolean activo
    }
    actuadores {
        uuid id PK
        uuid dispositivo_id FK
        varchar tipo_actuador
        numeric caudal_nominal_m3_h
        numeric potencia_kw
        varchar estado_actual
    }
    telemetria_lecturas {
        bigserial id PK
        uuid dispositivo_id FK
        uuid sensor_id FK
        uuid lectura_id UK
        timestamptz fecha_lectura
        numeric valor_si
        numeric latitud
        numeric longitud
        boolean cola_offline
    }
    telemetria_resumenes_diarios {
        bigserial id PK
        uuid unidad_id FK
        date fecha_local
        varchar variable
        numeric valor_min
        numeric valor_max
        numeric valor_prom
        numeric gdd_dia
        int conteo_lecturas
    }
    actuadores_eventos {
        bigserial id PK
        uuid actuador_id FK
        uuid ciclo_id FK
        timestamptz fecha_inicio
        timestamptz fecha_fin
        int duracion_segundos
        numeric volumen_m3
        numeric energia_kwh
        numeric costo_operativo_cop
        varchar origen
    }
    alertas {
        bigserial id PK
        uuid predio_id FK
        uuid unidad_id FK
        varchar modulo
        varchar severidad
        varchar codigo_alerta
        text titulo
        text mensaje
        varchar referencia_tipo
        text referencia_id
        boolean leida
        timestamptz leida_en
        timestamptz created_at
    }

    predios ||--o{ usuarios_predios : "vincula"
    perfiles_usuarios ||--o{ usuarios_predios : "pertenece"
    predios ||--o{ auditoria : "registra"
    predios ||--o{ unidades_productivas : "contiene"
    predios ||--o{ clientes : "comercializa"
    predios ||--o{ inventario_lotes : "almacena"
    predios ||--o{ kits_epp : "entrega"
    predios ||--o{ analisis_agua : "monitorea"
    predios ||--o{ libro_oficial_ica : "certifica"
    predios ||--o{ alertas : "notifica"

    especies_variedades ||--o{ etapas_fenologicas : "define"
    especies_variedades ||--o{ ciclos_productivos : "siembra"
    unidades_productivas ||--o{ ciclos_productivos : "ejecuta"
    unidades_productivas ||--o{ dispositivos_iot : "instala"
    unidades_productivas ||--o{ umbrales : "parametriza"
    unidades_productivas ||--o{ telemetria_resumenes_diarios : "resume"

    ciclos_productivos ||--o{ labores_culturales : "acumula"
    ciclos_productivos ||--o{ cosechas : "produce"
    ciclos_productivos ||--o{ aplicaciones_sanitarias : "recibe"
    ciclos_productivos ||--o{ incidencias_plagas : "reporta"
    ciclos_productivos ||--o{ actuadores_eventos : "imputa"

    cosechas ||--o{ ventas : "vende"
    clientes ||--o{ ventas : "compra"
    catalogo_insumos ||--o{ inventario_lotes : "lotes"
    catalogo_insumos ||--o{ aplicaciones_sanitarias : "aplica"
    inventario_lotes ||--o{ movimientos_inventario : "kardex"
    aplicaciones_sanitarias ||--o{ manejo_residuos_envases : "envases"

    dispositivos_iot ||--o{ sensores : "incorpora"
    dispositivos_iot ||--o{ actuadores : "controla"
    sensores ||--o{ telemetria_lecturas : "mide"
    actuadores ||--o{ actuadores_eventos : "ejecuta"
```

---

## 2. Diccionario de Dominios, Restricciones `CHECK` e Índices Clave

### 2.1 Discriminadores y Restricciones de Integridad
- `perfiles_usuarios.rol`: `CHECK (rol IN ('admin_productor', 'tecnico_agronomo', 'operario_campo'))` *(el actor técnico `nodo_iot_system` autentica por `dispositivos_iot.api_key_hash`, no como usuario humano)*.
- `unidades_productivas.tipo_explotacion` y `especies_variedades.tipo_explotacion`: `CHECK (tipo_explotacion IN ('hortalizas', 'hongos', 'apicultura', 'perennes'))`.
- `especies_variedades.clasificacion_climaterica`: `CHECK (clasificacion_climaterica IN ('climaterico', 'no_climaterico', 'no_aplica'))`.
- `labores_culturales.modalidad_pago`: `CHECK (modalidad_pago IN ('por_hora', 'por_jornal', 'destajo_kg'))` con `CHECK (cantidad_labor > 0 AND tarifa_unitaria_cop >= 0)`.
- `cosechas.grado_madurez`: `CHECK (grado_madurez IN ('inmaduro', 'verde_fisiologico', 'pinton', 'maduro_consumo', 'sobremaduro'))` y `calidad IN ('Extra', 'Primera', 'Segunda', 'Industrial')`.
- `inventario_lotes`: `CHECK (stock_disponible_si >= 0 AND stock_disponible_si <= stock_inicial_si)`.
- `alertas.severidad`: `CHECK (severidad IN ('info', 'advertencia', 'critica'))`.

### 2.2 Índices Críticos de Rendimiento e Idempotencia
1. `CREATE UNIQUE INDEX uq_telemetria_lectura_id ON telemetria_lecturas (lectura_id);` (`RNF-18`, idempotencia IoT).
2. `CREATE INDEX idx_telemetria_disp_fecha ON telemetria_lecturas (dispositivo_id, fecha_lectura DESC);` (consultas temporales y purga cuota `500 MB`).
3. `CREATE UNIQUE INDEX uq_resumen_diario_unidad_var ON telemetria_resumenes_diarios (unidad_id, fecha_local, variable);` (upsert *on-ingest* para GDD `RF-18`).
4. `CREATE UNIQUE INDEX uq_labores_client_uuid ON labores_culturales (client_uuid) WHERE client_uuid IS NOT NULL;` (`RNF-18`, cola offline FE).
5. `CREATE UNIQUE INDEX uq_plagas_client_uuid ON incidencias_plagas (client_uuid) WHERE client_uuid IS NOT NULL;` (`RNF-18`, cola offline FE).
6. `CREATE INDEX idx_inventario_fifo ON inventario_lotes (predio_id, insumo_id, fecha_vencimiento ASC) WHERE stock_disponible_si > 0;` (descuento FIFO).
7. `CREATE INDEX idx_libro_ica_unidad_id ON libro_oficial_ica (unidad_id, id DESC);` (encadenamiento SHA-256 por lote/unidad con `FOR UPDATE`).
8. `CREATE INDEX idx_alertas_predio_no_leidas ON alertas (predio_id, leida, created_at DESC);` (bandeja `/notifications`).

---

## 3. Vistas Seguras y Cálculos Financieros (`NUMERIC`)

### 3.1 `vw_rentabilidad_ciclos` (`RF-13`, `RF-30`, `RN-05`, `RNF-13`)
- **Acceso:** Exclusivo `admin_productor` (protegida por `security_invoker = true` + validación de rol en vista/RPC; devuelve `0` filas a otros roles).
- **Fórmulas exactas en `NUMERIC(14,2)`:**
  - `ingresos_totales_cop = COALESCE(SUM(ventas.ingreso_total_cop), 0)`
  - `costo_insumos_cop = COALESCE(SUM(aplicaciones_sanitarias.costo_insumo_cop), 0)`
  - `costo_mano_obra_cop = COALESCE(SUM(labores_culturales.costo_mano_obra_cop), 0)`
  - `costo_iot_cop = COALESCE(SUM(actuadores_eventos.costo_operativo_cop), 0)`
  - `costo_total_directo_cop = costo_insumos_cop + costo_mano_obra_cop + costo_iot_cop`
  - `margen_neto_cop = ingresos_totales_cop - costo_total_directo_cop`
  - `total_kg_cosechados = COALESCE(SUM(cosechas.cantidad_kg), 0)`
  - `punto_equilibrio_cop_kg = CASE WHEN total_kg_cosechados > 0 THEN ROUND(costo_total_directo_cop / total_kg_cosechados, 2) ELSE NULL END`

### 3.2 `vw_calendario_semaforico` (`RF-11`, `RN-06`)
Unifica por `predio_id` y rango de fechas con prioridad semafórica estricta:
- **Verde (`#2E7D32`):** `labores_culturales` + hitos de `ciclos_productivos` (`fecha_inicio`, etapas).
- **Amarillo (`#F9A825`):** intervalos `[fecha_aplicacion, fecha_liberacion_carencia]` de `aplicaciones_sanitarias`.
- **Rojo (`#D32F2F`):** `alertas` con `severidad = 'critica'` y `leida = false` + `fecha_cosecha_estimada` próxima (`<= 7 días`).

---

## 4. Seguridad, Aislamiento Multi-Predio y RBAC (Opción A — 0 % Acoplamiento a `auth.uid()`)

En Opción A, **toda conexión a PostgreSQL ocurre exclusivamente desde `backend/` vía `DATABASE_URL`** (el navegador jamás conecta directo a la BD ni usa `auth.uid()`):
- **Autenticación y roles:** validados en `backend/src/middlewares/{validateJwt, authorizeRole}.js` (`JWT access 15m` + tabla `sesiones` + 4 roles oficiales).
- **Aislamiento multi-predio obligatorio en SQL:** toda consulta en `backend/src/repositories/` filtra por pertenencia activa (`predios.propietario_id = $userId OR EXISTS (SELECT 1 FROM usuarios_predios up WHERE up.predio_id = ... AND up.usuario_id = $userId AND up.activo = TRUE)`).
- **Reglas de acceso por grupo de tablas (matriz obligatoria en Backend + BD):**

| Tablas | `SELECT` | `INSERT` / `UPDATE` | `DELETE` | Regla `RNF-13` / Protección Especial |
|---|---|---|---|---|
| `predios`, `unidades_productivas` | Usuarios vinculados en `usuarios_predios` (`activo = TRUE`) | Solo `admin_productor` del predio | Solo `admin_productor` | Tarifas `tarifa_m3_agua_cop`/`tarifa_kwh_cop` proyectadas solo para `admin_productor` |
| `perfiles_usuarios`, `sesiones`, `usuarios_predios` | Propio perfil o `admin_productor` | Solo `admin_productor` vía `/api/v1/usuarios` | Desactivación lógica (`activo = FALSE` + revocación `sesiones`) | `password_hash` jamás retornado en respuestas JSON |
| Catálogos (`departamentos`, `municipios`, `unidades_conversion`, `especies_variedades`, `etapas_fenologicas`, `catalogo_labores`, `catalogo_insumos`) | Todos los usuarios autenticados | `admin_productor` y `tecnico_agronomo` | Solo `admin_productor` (bloqueado si hay FKs activas) | Garantiza `RN-01` sin texto libre |
| `ciclos_productivos` | Usuarios del predio vía `unidad_id` | `admin_productor`, `tecnico_agronomo` | Solo `admin_productor` | Soporte `es_multicosecha` para `perennes` |
| `labores_culturales` | Usuarios del predio (`operario_campo` ve sus labores) | `admin_productor`, `tecnico_agronomo`; `operario_campo` solo `INSERT`/cierre propio | Solo `admin_productor` | Costos monetarios ocultos para `tecnico_agronomo`/`operario_campo` |
| `cosechas` | Usuarios del predio | `admin_productor`, `tecnico_agronomo`, `operario_campo` (`INSERT` pesaje físico) | Solo `admin_productor` (si sin ventas) | **Separada de `ventas`**; contiene `0` columnas financieras |
| `clientes`, `ventas` | **Solo `admin_productor`** del predio | **Solo `admin_productor`** | **Solo `admin_productor`** | **`RNF-13` estricto:** `operario_campo` y `tecnico_agronomo` reciben `403` |
| `inventario_lotes`, `movimientos_inventario`, `kits_epp`, `analisis_agua` | Usuarios del predio (`kits_epp`: operario ve solo el propio) | `admin_productor`, `tecnico_agronomo` | Solo `admin_productor` (bloqueado si referenciado) | `costo_unitario_si_cop` oculto a no-admin |
| `aplicaciones_sanitarias`, `manejo_residuos_envases`, `incidencias_plagas` | Usuarios del predio | `admin_productor`, `tecnico_agronomo`, `operario_campo` (`INSERT` asignado) | Prohibido en `aplicaciones_sanitarias` (corrección vía `libro_oficial_ica`) | Triggers EPP/stock/carencia/SHA-256 obligatorios |
| `libro_oficial_ica` | Usuarios del predio | **Solo `INSERT`** (vía triggers o nota correctiva autorizada) | **BLOQUEADO por trigger `BEFORE UPDATE OR DELETE`** | Inmutabilidad criptográfica `RNF-06` |
| `dispositivos_iot`, `sensores`, `umbrales`, `actuadores` | Usuarios del predio *(nunca expone `api_key_hash`)* | `admin_productor` (CRUD); `tecnico_agronomo` (`UPDATE` calibración/umbrales) | Solo `admin_productor` | `api_key_hash` excluido de proyecciones web |
| `telemetria_lecturas`, `telemetria_resumenes_diarios`, `actuadores_eventos` | Usuarios del predio | Escritura exclusiva vía `/api/v1/iot/telemetria` con `X-Device-Key` | Solo rutina de purga controlada (`> 30 d` en `dev`) | `costo_operativo_cop` reservado a `admin_productor` |
| `alertas`, `auditoria` | `alertas`: usuarios del predio; `auditoria`: solo `admin_productor` | `alertas`: `PATCH /:id/leer`; `auditoria`: solo inserción desde backend/triggers | Prohibido en `auditoria` | Trazabilidad completa exigida por DoD |

---

## 5. Triggers Transaccionales `PL/pgSQL` Críticos

1. **`trg_validar_aplicacion_y_descontar_fifo` (`BEFORE INSERT` en `aplicaciones_sanitarias`):**
   - Verifica kit EPP vigente (`fecha_vencimiento >= NEW.fecha_aplicacion`) del `NEW.operario_id` **para cualquier rol sin excepciones** (`RN-03`, `RF-28`). Si falla → `RAISE EXCEPTION 'EPP_VENCIDO: ...' USING ERRCODE = 'P0001'`.
   - Consulta lotes disponibles en `inventario_lotes` con `fecha_vencimiento >= NEW.fecha_aplicacion` ordenados por `fecha_vencimiento ASC` (`FOR UPDATE`). Si el insumo está vencido → `RAISE EXCEPTION 'INSUMO_VENCIDO: ...'`; si la suma disponible `< NEW.cantidad_aplicada_si` → `RAISE EXCEPTION 'STOCK_INSUFICIENTE: ...'`.
   - Descuenta stock FIFO, registra `movimientos_inventario`, calcula `NEW.costo_insumo_cop` (`NUMERIC`) y fija `NEW.fecha_liberacion_carencia = NEW.fecha_aplicacion + catalogo_insumos.periodo_carencia_dias`.
2. **`trg_anexar_libro_oficial_ica` (`AFTER INSERT` en `aplicaciones_sanitarias` y `manejo_residuos_envases`):**
   - Adquiere bloqueo de fila en el último asiento de `libro_oficial_ica` para la misma `unidad_id` (`SELECT hash_actual FROM libro_oficial_ica WHERE unidad_id = v_unidad_id ORDER BY id DESC LIMIT 1 FOR UPDATE`).
   - Construye `payload_canonico` (JSONB determinista con claves ordenadas) y calcula `hash_actual = encode(digest(payload_canonico::text || COALESCE(hash_anterior, 'GENESIS'), 'sha256'), 'hex')` usando `pgcrypto`.
   - Inserta en `libro_oficial_ica`. La tabla cuenta con trigger `BEFORE UPDATE OR DELETE` que siempre lanza excepción `LIBRO_ICA_INMUTABLE` (`ERRCODE = 'P0001'`), garantizando inmutabilidad en cualquier PostgreSQL 15+ estándar.
3. **`trg_calcular_costo_actuador_iot` (`BEFORE INSERT` en `actuadores_eventos`):**
   - Calcula `duracion_segundos = EXTRACT(EPOCH FROM (NEW.fecha_fin - NEW.fecha_inicio))::int`.
   - Deriva `volumen_m3 = ROUND((duracion_segundos / 3600.0) * actuador.caudal_nominal_m3_h, 4)` y `energia_kwh = ROUND((duracion_segundos / 3600.0) * actuador.potencia_kw, 4)`.
   - Multiplica por `predios.tarifa_m3_agua_cop` y `predios.tarifa_kwh_cop` en `NUMERIC(14,2)` para persistir `NEW.costo_operativo_cop`.
4. **Auditoría de mutaciones (`auditoria`):**
   - Toda mutación crítica registra automáticamente en `auditoria` el `usuario_id` autenticado en Express, `accion`, `entidad`, `entidad_id`, resumen no sensible (`datos_antes`/`datos_despues`) e `ip_origen` (jamás guarda secretos ni `password_hash`).

---

## 6. Política de Retención de Telemetría (Cuota `500 MB` Free Tier)

1. **Agregación *on-ingest*:** Cada lote recibido por `ingest-telemetria-iot` hace `UPSERT` en `telemetria_resumenes_diarios` actualizando `valor_min`, `valor_max`, `valor_prom`, `conteo_lecturas` y, para temperatura, calculando `gdd_dia = GREATEST(0, ((valor_max + valor_min)/2) - t_base_c)` para actualizar `ciclos_productivos.gdd_acumulados` y `fecha_cosecha_estimada` (`RF-18`).
2. **Purga controlada de lecturas crudas:** Función SQL `public.purgar_telemetria_cruda(dias_retencion int DEFAULT 30)` ejecutable por `admin_productor` o job programado externo que elimina filas de `telemetria_lecturas` con `fecha_lectura < now() - make_interval(days => dias_retencion)`, manteniendo intactos `telemetria_resumenes_diarios`, `actuadores_eventos`, `alertas` y el `libro_oficial_ica` (retención normativa `>= 5 años`, `RNF-17`).
