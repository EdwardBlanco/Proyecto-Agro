# Especificación de Requisitos Nivelada (`docs/requisitos.md`)

- **Proyecto:** SENAagro — Plataforma de Gestión Agropecuaria, Trazabilidad ICA y Agrotrónica IoT
- **Versión:** `2.2 (Release 1 Nivelado)` | **Fecha:** `2026-11-30` | **Estado:** `Aprobado`
- **Trazabilidad:** Alinea `Trabajo de Grado.docx`, `docs/decisiones.md` (`ADR-001..ADR-020`) y el catálogo base *"Una huerta para todos"*.

---

## 1. Frontera Explícita de Alcance: Release 1 (MVP) vs. Release 2

### 1.1 Incluido en Release 1 (MVP)
- **Seguridad y Gobernanza:** Autenticación Supabase Auth, RBAC de 4 roles (`RF-00A`), aislamiento multi-predio (`RF-00B`), auditoría de mutaciones y catálogos cerrados normalizados (`RF-10`, `RN-01`).
- **Bloque A — Operación Comercial, Productiva y Finanzas:** Predios y unidades multisector parametrizadas por `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`) con mapa Leaflet/OSM (`RF-01`), conversión configurable de unidades SI (`RNF-09`), densidad/capacidad (`RF-02`), cronograma fenológico (`RF-05`), cálculo GDD (`RF-18`), labores culturales híbridas hora/jornal/destajo (`RF-19`, `RF-37`), vista móvil `"Mi Jornada Operativa"` con cola offline (`RNF-05`, `RNF-18`), registro de cosechas (`RF-38`), autorización de despacho unificada (`RF-06 + RF-26`), clientes (`RF-36`), ventas sin facturación DIAN (`RF-31`), margen de contribución neto (`RF-13`) y punto de equilibrio `COP/kg` (`RF-30`).
- **Bloque B — Cadena ICA e Inventario Fitosanitario:** Inventario FIFO de insumos con bloqueo de vencidos (`RF-15`), alertas de vencimiento `< 30 días` (`RF-16`), gestión y validación de vigencia de EPP para todos los roles (`RF-28`), registro de incidencias de plagas (`RF-17`), análisis de calidad de agua (`RF-33`), aplicaciones sanitarias y Libro Oficial ICA solo-inserción con cadena SHA-256 verificable (`RF-12`, `RNF-06`), bloqueo duro por periodo de carencia (`RF-26`), triple lavado de envases (`RF-29`) y reporte oficial PDF ICA generado en servidor (`RF-32`).
- **Bloque C — Agrotrónica IoT, Simulador y Alertas:** Registro de dispositivos y sensores con `X-Device-Key` hasheada (`RF-34`), umbrales configurables por unidad (`RF-35`), polling remoto de configuración y calibración (`RF-22`, `RNF-15` software), ingesta por lotes idempotente (`lecturaId`), riego automatizado (`RF-07`), microclima/choque térmico (`RF-08`, `RF-24`), telemetría acústica/térmica apícola (`RF-09`), detección de fugas (`RF-23`), geofencing Haversine `50 m` en Leaflet/OSM (`RF-25`), simulador Node con modo autónomo offline (`RF-20`, benchmark hasta 10 nodos), calendario semafórico completo (`RF-11`, `RN-06`) y bandeja de alertas in-app (`RF-39`).

### 1.2 Diferido Explícitamente a Release 2 (Fuera de Alcance Release 1)
- `RF-03` — Previsión dinámica avanzada de insumos y presupuestos por meta de producción.
- `RF-04` — Trazabilidad dedicada de semilleros, propagación y pasteurización de sustratos.
- `RF-14` — Motor formal de historial de rotación y reglas de descanso por familias botánicas.
- `RF-21` — Monitoreo y alertas de batería/voltaje `< 20 %` en nodos IoT.
- `RF-27` — Registro y calendario de calibración de equipos mecánicos de aspersión.
- Planificación de siembra escalonada a partir de proyección de ventas semanal (`kg/semana`).
- Notificaciones externas por correo electrónico (el **Bot de Telegram** queda descartado definitivamente para Release 1 y Release 2).
- Facturación electrónica / integración DIAN y distribución binaria OTA en hardware físico.

---

## 2. Glosario Oficial (Lenguaje Ubicuo)

- **Predio:** Finca o unidad territorial registrada en el sistema con ubicación geográfica, área total en `m²` y tarifas base de agua (`COP/m³`) y energía (`COP/kWh`).
- **Unidad Productiva:** Subdivisión operativa de un predio tipificada por el discriminador `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`). Nunca se codifican reglas por nombre literal del cultivo.
- **Ciclo Productivo:** Periodo biológico gestionado sobre una unidad productiva (desde siembra/inoculación/instalación hasta cierre). En `perennes` soporta múltiples cosechas dentro del mismo ciclo.
- **Periodo de Carencia (PC):** Número mínimo de días calendario posteriores a una aplicación química durante los cuales queda prohibida cualquier cosecha, despacho o venta del ciclo (`fecha_liberacion_carencia = fecha_aplicacion + periodo_carencia_dias`).
- **Cosecha:** Registro operativo en campo del peso físico recolectado (`kg`), calidad y grado de madurez de un ciclo. No contiene precios ni información financiera.
- **Venta:** Registro comercial vinculado a una o varias cosechas autorizadas y a un `Cliente`, con precio unitario y total en `NUMERIC` COP. Visible exclusivamente para `admin_productor`.
- **Autorización de Despacho (`autorizar_despacho`):** Validación transaccional única en servidor que evalúa simultáneamente madurez logística (`RF-06`) y ausencia de carencia activa (`RF-26`) antes de habilitar salida comercial.
- **Libro Oficial ICA (`libro_oficial_ica`):** Registro regulatorio inmutable (*append-only*) donde cada asiento encadena `SHA-256(contenido_canonico || hash_anterior_del_lote)`. Las correcciones son nuevos asientos referenciando el asiento previo.
- **Umbral Agrotrónico:** Parámetro configurable en base de datos por unidad/sensor descargado periódicamente por el nodo IoT para ejecutar control autónomo local.

---

## 3. Reglas de Negocio Verificables (`RN-01` a `RN-06`)

- **`RN-01` (Cero Texto Libre en Variables Críticas):** Todo campo paramétrico que impacte trazabilidad ICA o finanzas (especies, variedades, etapas fenológicas, insumos con Registro ICA, tipos de labor, calidades, unidades de conversión) debe seleccionarse exclusivamente desde catálogos maestros cerrados con integridad referencial en PostgreSQL.
- **`RN-02` (Bloqueo Duro por Periodo de Carencia y Madurez):** Para toda aplicación química se calcula `fecha_liberacion_carencia = fecha_aplicacion + periodo_carencia_dias`. El RPC `autorizar_despacho` rechaza con conflicto de negocio (`409`) cualquier intento de despacho/venta si `fecha_operacion <= max(fecha_liberacion_carencia)` del ciclo **o** si el grado de madurez incumple la clasificación fisiológica (`climaterico` / `no_climaterico`) de la especie.
- **`RN-03` (Validación Universal de EPP, Vencimiento y Stock FIFO):** Antes de persistir una aplicación química, el servidor verifica que: (a) el operario aplicador —**sin excepciones por rol**— posea kit EPP vigente (`fecha_vencimiento >= fecha_aplicacion`), (b) el lote de insumo no esté vencido (`fecha_vencimiento >= fecha_aplicacion`), y (c) exista stock suficiente para descontar atómicamente en orden FIFO.
- **`RN-04` (Umbrales Agrotrónicos Configurables por Tipo de Explotación):** Los umbrales viven en la tabla `umbrales` y se descargan al nodo por polling (`RF-20`). Valores semilla iniciales de referencia:
  - `hortalizas` (ej. Pimentón): `humedad_suelo < 40 %` abre electroválvula; cierra al alcanzar `>= 70 %`. Flujo `> 0 L/min` con válvula cerrada dispara alarma crítica de fuga (`RF-23`).
  - `hongos` (ej. Orellanas): óptimo `18–24 °C` y `80–90 % HR`; `temperatura > 26 °C` activa extracción hasta retornar a `< 23 °C` (`RF-24`); `HR < 75 %` activa nebulización.
  - `apicultura`: rango acústico normal `150–250 Hz`; frecuencia `> 300 Hz` sostenida por `> 10 min` (`RF-09`) o desplazamiento GPS `> radio_geofence_m` (`50 m` default, `RF-25`) dispara alerta crítica.
- **`RN-05` (Precisión Exacta del Margen de Contribución Neto y Punto de Equilibrio):** Todos los montos se persisten y calculan en `NUMERIC` COP (prohibido `FLOAT` en BD o `Number` flotante para acumuladores monetarios):
  - `Margen_Neto = Ingresos_Ventas - (Costo_Insumos + Costo_Mano_Obra + Costo_Operativo_IoT)`
  - `Punto_Equilibrio_COP_kg = Costo_Total_Directo / Total_Kg_Cosechados` (para `kg > 0`).
- **`RN-06` (Codificación Semafórica Estricta del Calendario):**
  - **Verde (`#2E7D32`):** Siembras, etapas fenológicas y labores culturales programadas/ejecutadas.
  - **Amarillo (`#F9A825`):** Días bloqueados por Periodo de Carencia activo tras aplicación química.
  - **Rojo (`#D32F2F`):** Alertas críticas IoT activas, anomalías sanitarias críticas o ventanas de cosecha inminentes.

---

## 4. Requisitos Funcionales en Formato EARS (Release 1)

> Patrón EARS: *Cuando [evento/condición], el sistema debe [acción verificable].*

### 4.1 Seguridad, Gobernanza y Catálogos

| ID | Prioridad | Módulo | Especificación EARS |
|---|---|---|---|
| `RF-00A` | Must | Seguridad | Cuando un `admin_productor` crea, edita o desactiva una cuenta, el sistema debe validar unicidad de correo, asignar uno de los 3 roles humanos oficiales (`admin_productor`, `tecnico_agronomo`, `operario_campo`), aplicar políticas RLS y registrar el evento en `auditoria`. |
| `RF-00B` | Must | Seguridad | Cuando un usuario inicia sesión, el sistema debe restringir automáticamente todas las consultas y mutaciones a los predios vinculados en `usuarios_predios`, rechazando accesos fuera de su ámbito (`403` / 0 filas). |
| `RF-10` | Must | Catálogos | Cuando un formulario solicita especie, etapa, labor, insumo o unidad de medida, el sistema debe servir únicamente catálogos cerrados activos de PostgreSQL y rechazar valores fuera de catálogo (`422`). |

### 4.2 Bloque A — Operación Comercial, Productiva y Finanzas

| ID | Prioridad | Módulo | Especificación EARS |
|---|---|---|---|
| `RF-01` | Must | Predios | Cuando un `admin_productor` registra un predio y sus unidades productivas, el sistema debe clasificar cada unidad mediante `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`), guardar dimensiones en SI (`m²`/`m³`), tarifas en `NUMERIC` COP y coordenadas georreferenciadas sobre Leaflet/OSM. |
| `RF-02` | Must | Planificación | Cuando se selecciona una unidad y una especie, el sistema debe ejecutar la función pura de densidad/capacidad (plantas por `m²`, bolsas por `m³` o colmenas por apiario) usando los parámetros SI de `especies_variedades`. |
| `RF-05` | Must | Planificación | Cuando se crea o actualiza un ciclo productivo con `fecha_inicio` y especie, el sistema debe generar el cronograma de etapas fenológicas acumuladas y calcular la `fecha_cosecha_estimada`. |
| `RF-06` | Must | Despacho | Cuando se solicita autorización de despacho para una cosecha, el sistema debe validar en el RPC `autorizar_despacho` que el `grado_madurez` sea compatible con la clasificación fisiológica (`climaterico`/`no_climaterico`) de la especie y rechazar con `409` si está inmaduro. |
| `RF-11` | Must | Visualización | Cuando un usuario consulta el calendario del predio, el sistema debe consolidar labores (Verde `#2E7D32`), periodos de carencia (Amarillo `#F9A825`) y alertas críticas/cosechas (Rojo `#D32F2F`) con fechas convertidas a `America/Bogota`. |
| `RF-13` | Must | Finanzas | Cuando un `admin_productor` consulta rentabilidad de un ciclo o predio, el sistema debe calcular en servidor con `NUMERIC` el Margen Neto (`RN-05`) consolidando ventas, insumos, mano de obra y costos IoT. |
| `RF-18` | Must | Planificación | Cuando existen resúmenes diarios de temperatura (`t_min`, `t_max`) para un ciclo, el sistema debe ejecutar la función pura `GDD_dia = max(0, ((t_max + t_min)/2) - t_base)` y recalcular la `fecha_cosecha_estimada`. |
| `RF-19` | Must | Campo | Cuando un operario o técnico registra una labor cultural, el sistema debe exigir `labor_codigo` de catálogo cerrado, aceptar pago híbrido (`por_hora`, `por_jornal` o `destajo_kg`), calcular `costo_mano_obra_cop` en `NUMERIC` y soportar sincronización idempotente (`client_uuid`). |
| `RF-30` | Must | Finanzas | Cuando un `admin_productor` consulta el punto de equilibrio de un ciclo con producción `> 0 kg`, el sistema debe calcular con función pura `Costo_Total_Directo / Kg_Cosechados` en `COP/kg` (`NUMERIC`). |
| `RF-31` | Must | Comercial | Cuando un `admin_productor` registra una venta sobre una cosecha autorizada por `autorizar_despacho`, el sistema debe vincularla a un `Cliente`, convertir unidades comerciales (`kg`, `carga_125kg`, `canastilla`) a SI y actualizar ingresos del ciclo sin emitir facturación electrónica DIAN. |

### 4.3 Bloque B — Cadena ICA e Inventario Fitosanitario

| ID | Prioridad | Módulo | Especificación EARS |
|---|---|---|---|
| `RF-12` | Must | Trazabilidad ICA | Cuando se registra una aplicación sanitaria válida, el sistema debe validar EPP vigente (`RF-28`), lote no vencido (`RF-16`) y stock FIFO (`RF-15`), calcular `fecha_liberacion_carencia`, descontar inventario y anexar un asiento inmutable con cadena `SHA-256` en `libro_oficial_ica`. |
| `RF-15` | Must | Inventario | Cuando ingresan o se consumen insumos, el sistema debe controlar lotes por fecha de vencimiento (FIFO), actualizar saldo atómicamente y rechazar cualquier consumo con stock insuficiente (`409`). |
| `RF-16` | Must | Inventario | Cuando un lote de insumo está a `< 30 días` de vencer, el sistema debe generar alerta in-app *on-read*; si la fecha de vencimiento ya expiró, el servidor debe bloquear su consumo (`409`). |
| `RF-17` | Should | Sanidad | Cuando un usuario de campo reporta una incidencia fitosanitaria o anomalía en colmena/sustrato, el sistema debe asociarla al ciclo activo (con soporte offline `client_uuid`), registrar severidad y emitir alerta al `tecnico_agronomo`. |
| `RF-26` | Must | Despacho / ICA | Cuando se intenta despachar o vender producción de un ciclo con `fecha_operacion <= max(fecha_liberacion_carencia)`, el RPC `autorizar_despacho` debe rechazar la operación (`409`) informando la fecha exacta de liberación. |
| `RF-28` | Must | Seguridad BPA | Cuando se gestionan kits EPP por operario y se intenta registrar una aplicación química, el servidor debe rechazar (`409`) si el aplicador (de cualquier rol) no tiene un kit EPP vigente a la fecha de aplicación. |
| `RF-29` | Should | Ambiente BPA | Cuando se registra disposición de envases vacíos (triple lavado, perforado y centro de acopio), el sistema debe vincularla a la aplicación sanitaria y registrar asiento en `libro_oficial_ica`. |
| `RF-32` | Must | Reporte ICA | Cuando un `admin_productor` o `tecnico_agronomo` solicita el reporte oficial ICA para un predio y rango de fechas, la Edge Function debe consolidar aplicaciones, EPP, residuos, agua, cosechas y verificación SHA-256 generando un PDF descargable con `pdf-lib` (y CSV complementario). |
| `RF-33` | Should | Inocuidad | Cuando se registran resultados fisicoquímicos/microbiológicos de agua de riego, el sistema debe evaluar límites normativos BPA y generar alerta in-app si resulta no apta para riego. |

### 4.4 Bloque C — Agrotrónica IoT y Automatización

| ID | Prioridad | Módulo | Especificación EARS |
|---|---|---|---|
| `RF-07` | Must | IoT Riego | Cuando el nodo/simulador reporta humedad bajo el umbral mínimo y posterior cierre al alcanzar el óptimo, el sistema debe registrar inicio, fin, duración, volumen estimado (`m³`) y costo operativo (`NUMERIC` COP) del actuador. |
| `RF-08` | Must | IoT Hongos | Cuando se reciben lecturas de temperatura y humedad relativa fuera del rango configurado en `umbrales`, el sistema debe registrar los eventos de extracción/nebulización, su costo energético y las alertas correspondientes. |
| `RF-09` | Must | IoT Apicultura | Cuando las lecturas acústicas de una colmena superan el umbral crítico (`> 300 Hz`) de forma sostenida (`> 10 min`), el sistema debe emitir una alerta crítica roja en `alertas` y calendario. |
| `RF-20` | Must | IoT Autonomía | Cuando el nodo/simulador pierde conectividad con Supabase, debe continuar aplicando los umbrales cacheados localmente, encolar lecturas/eventos con `lecturaId` único y sincronizarlos por lote con reintentos al recuperar señal. |
| `RF-22` | Should | IoT Config | Cuando un `admin_productor` o `tecnico_agronomo` modifica `factor_calibracion` o `umbrales` de un sensor, el sistema debe exponer la nueva configuración en la siguiente consulta de polling del dispositivo. |
| `RF-23` | Must | IoT Fugas | Cuando una lectura reporta `caudal_agua_l_min > 0` mientras el actuador de electroválvula está en estado `apagado`, el servidor debe disparar inmediatamente *on-ingest* una alerta crítica de fuga hídrica. |
| `RF-24` | Must | IoT Térmico | Cuando una sala reporta temperatura superior al umbral crítico de choque térmico (`> 26 °C`), el sistema debe registrar la alerta crítica y el evento de ventilación/nebulización hasta retornar bajo el umbral seguro (`< 23 °C`). |
| `RF-25` | Must | IoT Geofencing | Cuando una lectura GPS de un apiario arroja una distancia geodésica Haversine superior a `radio_geofence_m` (`50 m` default), el sistema debe generar alerta crítica antirrobo y mostrar la posición/radio en Leaflet/OSM. |

### 4.5 Módulos Implícitos Formalizados (`RF-34` a `RF-39` — `ADR-019`)

| ID | Prioridad | Módulo | Especificación EARS |
|---|---|---|---|
| `RF-34` | Must | IoT Dispositivos | Cuando un `admin_productor` registra un dispositivo IoT y sus sensores/actuadores, el sistema debe generar una `X-Device-Key` única (almacenada solo como hash SHA-256), registrar `firmware_version` (`RNF-15`) y autenticar toda petición IoT (`401`/`403`). |
| `RF-35` | Must | IoT Umbrales | Cuando un `admin_productor` o `tecnico_agronomo` parametriza umbrales mínimos/máximos e histéresis por unidad y variable, el sistema debe persistirlos en `umbrales` y servirlos al nodo vía polling. |
| `RF-36` | Must | Comercial | Cuando un `admin_productor` gestiona compradores en `clientes`, el sistema debe almacenar identificación comercial y permitir vincularlos a cada venta (`RF-31`), bloqueando acceso a otros roles (`RNF-13`). |
| `RF-37` | Must | Costos / MO | Cuando se registran tarifas de mano de obra (`por_hora`, `por_jornal`, `destajo_kg`) y consumos de insumos/IoT, el sistema debe normalizar todo costo directo en `NUMERIC` COP hacia el ciclo correspondiente. |
| `RF-38` | Must | Cosecha | Cuando un `operario_campo`, `tecnico_agronomo` o `admin_productor` registra el pesaje de una recolección, el sistema debe persistirlo en la tabla independiente `cosechas` (`cantidad_kg`, `calidad`, `grado_madurez`) sin exponer precios ni datos de `ventas`. |
| `RF-39` | Must | Alertas | Cuando ocurre un evento crítico (IoT, fuga, geofencing, vencimiento `< 30 d`, calidad de agua no apta, plaga crítica o carencia), el sistema debe persistir una notificación en la tabla `alertas` visible en `/notifications`, con contador de no leídas y estado de lectura por usuario/predio. |

---

## 5. Requisitos No Funcionales (`RNF-01` a `RNF-20`)

| ID | Categoría ISO 25010 | Criterio Medible / Alcance en Release 1 |
|---|---|---|
| `RNF-01` | Mantenibilidad / UI | Frontend SPA modular en Vue 3 + Quasar 2 + Pinia 3 con paleta institucional `#123D29` / `#2E7D32` y 6 estados UI obligatorios. |
| `RNF-02` | Integridad de datos | PostgreSQL 3FN en Supabase con claves foráneas, `CHECK`, `NUMERIC`, triggers transaccionales ACID y migraciones versionadas no destructivas. |
| `RNF-03` | Desempeño IoT | Latencia `p95 < 2.000 ms` medida en benchmark contra `dev` con hasta 10 nodos concurrentes *(excepción free tier documentada en `ADR-015`)*. |
| `RNF-04` | Seguridad RBAC/RLS | `100 %` de tablas con RLS habilitado y políticas verificadas por rol y predio; `0` secretos en código/logs; validación Zod en Edge Functions. |
| `RNF-05` | Fiabilidad Offline | Cola offline persistente en FE (`pinia-plugin-persistedstate`) para labores/plagas y buffer local en `simulador/` Node. |
| `RNF-06` | Integridad ICA | `libro_oficial_ica` solo-inserción (`REVOKE UPDATE/DELETE`) con cadena `SHA-256` verificable por RPC. |
| `RNF-07` | Eficiencia Hardware | **Solo documentación de diseño físico** (Deep Sleep ESP32 / solar). |
| `RNF-08` | Usabilidad Móvil | Diseño responsivo funcional desde `320 px` (`4"`) hasta escritorio, sin elementos críticos ocultos ni texto `< 12 px`. |
| `RNF-09` | Compatibilidad SI | Persistencia estricta en SI (`m²`, `kg`, `L`) con conversión bidireccional mediante tabla `unidades_conversion` (`ha`, `fanegada`, `m²`, `m³`, `kg`, `ton`, `L`, `carga_125kg`, `canastilla`). |
| `RNF-10` | Recuperabilidad | Procedimiento verificado `pg_dump`/`pg_restore` con tiempo de restauración documentado *(sin PITR automático en capa gratuita)*. |
| `RNF-11` | Concurrencia IoT | Validación automatizada de **10 nodos concurrentes** contra `dev` sin pérdida ni bloqueos *(escala 50 nodos sujeta a plan pago, `ADR-015`)*. |
| `RNF-12` | Accesibilidad Campo | Contraste mínimo WCAG AA en superficies sólidas sin transparencias bajo luz solar y navegación básica por teclado. |
| `RNF-13` | Confidencialidad | `HTTPS + RLS` + separación `cosechas`/`ventas`: `0` exposición de precios, tarifas, costos ni márgenes a `operario_campo` y `tecnico_agronomo`. |
| `RNF-14` | Eficiencia Red | Payloads JSON compactos en lote para ingesta IoT minimizando consumo de datos rurales. |
| `RNF-15` | Mantenibilidad IoT | Campo `firmware_version` y polling remoto de umbrales/calibración implementados; OTA binario físico solo documentado. |
| `RNF-16` | Hardware IP65 | **Solo documentación de diseño físico** (encapsulado IP65). |
| `RNF-17` | Retención 5 años | Política de retención normativa de 5 años para `libro_oficial_ica` + script verificado `pg_dump`/`pg_restore`. |
| `RNF-18` | Idempotencia | `UNIQUE(lectura_id)` en telemetría y `UNIQUE(client_uuid)` en mutaciones offline garantizando inserción única ante reintentos. |
| `RNF-19` | Protección Eléctrica | **Solo documentación de diseño físico** (optoacopladores/relés). |
| `RNF-20` | Modularidad | Cero nombres de cultivos quemados en código; nuevos predios o especies se agregan solo mediante datos/catálogos. |

---

## 6. Matriz RBAC Oficial (`Módulo × Rol × Acción`)

> **Regla innegociable:** Todo permiso se aplica en **PostgreSQL RLS** y **Edge Functions**. Ocultar vistas o botones en Quasar es únicamente UX.

| Recurso / Módulo | `admin_productor` | `tecnico_agronomo` | `operario_campo` | `nodo_iot_system` | Alcance de Datos |
|---|---|---|---|---|---|
| Usuarios y asignación multi-predio (`RF-00A/B`) | `CRUD` | `-` | `-` | `-` | Solo sus predios |
| Predios y unidades (`RF-01`) | `CRUD` | `R` (sin tarifas COP) | `R` (sin tarifas COP) | `-` | `usuarios_predios` |
| Catálogos y conversión SI (`RF-10`, `RNF-09`) | `CRUD` | `CRUD` (técnicos) | `R` | `-` | Global / Predio |
| Ciclos, densidad, fenología, GDD (`RF-02/05/18`) | `CRUD` | `CRUD` | `R` | `-` | `usuarios_predios` |
| Labores culturales (`RF-19`) | `CRUD` (ve costos) | `CRU` (sin costos) | `CR` propias (sin costos) | `-` | `usuarios_predios` |
| Cosechas físicas `kg` (`RF-38`, `RF-06`) | `CRUD` | `CRU` | `CR` (pesaje `kg`, sin precios) | `-` | `usuarios_predios` |
| Clientes y Ventas (`RF-36`, `RF-31`) | `CRUD` | **`-` (Bloqueado `RNF-13`)** | **`-` (Bloqueado `RNF-13`)** | `-` | `usuarios_predios` |
| Finanzas: Margen y Punto Equilibrio (`RF-13/30`) | `R` | **`-` (Bloqueado `RNF-13`)** | **`-` (Bloqueado `RNF-13`)** | `-` | `usuarios_predios` |
| Inventario FIFO y Vencimientos (`RF-15/16`) | `CRUD` (ve costos) | `CRUD` (sin costos) | `R` (disponibilidad) | `-` | `usuarios_predios` |
| Kits EPP (`RF-28`) | `CRUD` | `CRUD` | `R` (solo propio) | `-` | `usuarios_predios` |
| Aplicaciones sanitarias y Residuos (`RF-12/29`) | `CR` (EPP obligatorio) | `CR` (EPP obligatorio) | `CR` prescritas (EPP obligatorio) | `-` | `usuarios_predios` |
| Libro Oficial ICA (`RF-12`, `RNF-06`) | `R` + corrección append-only + PDF `RF-32` | `R` + corrección append-only + PDF `RF-32` | `R` (resumen propio) | `-` | `usuarios_predios` |
| Incidencias plagas y Agua (`RF-17/33`) | `CRUD` | `CRUD` | `CR` (plagas) / `R` (agua) | `-` | `usuarios_predios` |
| Dispositivos, Sensores, Umbrales (`RF-22/34/35`) | `CRUD` | `RU` (calibración y umbrales) | `R` | `R` (solo propia config por polling) | `usuarios_predios` / `dispositivo_id` |
| Telemetría y Actuadores (`RF-07/08/09/23/24/25`) | `R` (ve costos IoT) | `R` (sin costos IoT) | `R` (solo alertas/estado) | `C` (solo propio `dispositivo_id`, `X-Device-Key`) | `usuarios_predios` / `dispositivo_id` |
| Alertas in-app y Calendario (`RF-11/39`) | `RU` (marcar leída) | `RU` (marcar leída) | `RU` (sus tareas/alertas) | `C` (vía *on-ingest*) | `usuarios_predios` |
| Bitácora `auditoria` | `R` | `-` | `-` | `-` | `usuarios_predios` |
