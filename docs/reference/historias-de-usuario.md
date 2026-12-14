# Historias de Usuario — Release 1 (`docs/product/historias-de-usuario.md`)

- **Versión:** `1.0 (Release 1)` | **Fecha:** `2026-11-30`
- **Convención:** Cada historia `HU-xxx` incluye trazabilidad (`RF`/`RN`/`ADR`), prioridad (`P0`/`P1`) y 4 criterios BDD obligatorios (**camino feliz**, **validación/error**, **estado vacío** y **permiso denegado `403`**).

---

## Épica 1 — Seguridad, Autenticación y Gobernanza Multi-Predio

### `HU-001` — Autenticación segura con Supabase Auth y redirección por rol
- **Como** usuario registrado (`admin_productor`, `tecnico_agronomo` u `operario_campo`)
- **Quiero** iniciar y cerrar sesión de forma segura mediante Supabase Auth
- **Para** acceder únicamente a los módulos y predios autorizados sin almacenar contraseñas en `localStorage`
- **Trazabilidad:** `RF-00A`, `RNF-04`, `ADR-001`, `ADR-008` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un usuario activo con credenciales válidas, cuando inicia sesión en `/login`, entonces recibe sesión JWT válida de Supabase y es redirigido a `/dashboard` (admin/técnico) o `/operario` (`operario_campo`).
  2. **Error:** Dado un correo o contraseña incorrectos, cuando envía el formulario, entonces ve mensaje en español sin recargar ni guardar contraseñas en `localStorage`.
  3. **Vacío:** Dado un envío con campos vacíos, cuando pulsa Ingresar, entonces el formulario resalta los campos requeridos sin llamar a la API.
  4. **Permisos:** Dado un usuario desactivado (`activo = false`), cuando intenta autenticarse o consultar datos, entonces el sistema bloquea el acceso (`401`/`403`) y lo redirige a `/login`.

### `HU-002` — Administración de usuarios, roles oficiales y asignación multi-predio
- **Como** `admin_productor`
- **Quiero** crear, editar, desactivar usuarios y asignarlos a uno o más de mis predios
- **Para** controlar quién opera cada finca bajo los 3 roles humanos oficiales
- **Trazabilidad:** `RF-00A`, `RF-00B`, `ADR-008` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un `admin_productor` autenticado, cuando crea un usuario con rol `operario_campo` y lo vincula al Predio A, entonces se crea la cuenta, su perfil y su fila en `usuarios_predios`, quedando registrado en `auditoria`.
  2. **Error:** Dado un correo ya existente o un rol fuera del catálogo oficial (ej. `superadmin`), cuando envía la petición, entonces `admin-usuarios` responde `409`/`422` en español.
  3. **Vacío:** Dado un predio sin usuarios adicionales asignados, cuando abre `/usuarios`, entonces muestra estado `Empty` con CTA `+ Nuevo usuario`.
  4. **Permisos:** Dado un `tecnico_agronomo` u `operario_campo`, cuando intenta acceder a `/usuarios` o invocar `POST /functions/v1/admin-usuarios`, entonces la UI bloquea la ruta y el servidor responde `403`.

### `HU-003` — Aislamiento multi-predio estricto en todas las consultas
- **Como** usuario asignado únicamente al Predio A
- **Quiero** que todas las vistas y consultas filtren automáticamente por mis predios asignados
- **Para** impedir fugas de información entre fincas distintas
- **Trazabilidad:** `RF-00B`, `RNF-04` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un usuario vinculado solo al Predio A, cuando consulta predios, unidades o ciclos, entonces recibe únicamente registros del Predio A.
  2. **Error:** Dado un intento de insertar una unidad o labor referenciando un `predio_id` ajeno, cuando ejecuta la mutación, entonces PostgreSQL RLS rechaza la operación.
  3. **Vacío:** Dado un usuario recién creado sin predios vinculados aún, cuando entra al panel, entonces ve estado `Empty` informando que debe solicitar asignación al administrador.
  4. **Permisos:** Dado un intento directo por API de leer un `ciclo_id` del Predio B, cuando consulta PostgREST/RPC, entonces recibe `0` filas o `403`/`404`.

---

## Épica 2 — Predios, Unidades Multisector, Catálogos y Mapas Leaflet

### `HU-004` — Gestión de predios y unidades tipificadas con discriminador `tipo_explotacion`
- **Como** `admin_productor`
- **Quiero** registrar predios (con tarifas de agua y energía en `NUMERIC` COP) y subdividirlos en unidades según `tipo_explotacion` (`hortalizas`, `hongos`, `apicultura`, `perennes`)
- **Para** modelar fincas multisector sin quemar nombres de cultivos en código
- **Trazabilidad:** `RF-01`, `RNF-09`, `RNF-20`, `ADR-005` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un `admin_productor`, cuando registra un predio en hectáreas (`RNF-09`) y crea una unidad `perennes` o `hortalizas`, entonces el sistema guarda `area_total_m2` y `capacidad_valor_si` en SI (`m²`/`m³`) y tarifas en `NUMERIC`.
  2. **Error:** Dado un área `<= 0` o un `tipo_explotacion` inválido, cuando guarda, entonces recibe `422` sin perder el formulario.
  3. **Vacío:** Dado un predio nuevo sin unidades, cuando abre su detalle, entonces se muestra estado `Empty` con CTA `+ Nueva unidad productiva`.
  4. **Permisos:** Dado un `tecnico_agronomo` u `operario_campo`, cuando consulta predios, entonces no ve botones de edición ni tarifas monetarias (`RNF-13`) y un `POST`/`PATCH` directo retorna `403`.

### `HU-005` — Georreferenciación de predios y unidades sobre Leaflet + OpenStreetMap
- **Como** `admin_productor`
- **Quiero** seleccionar y visualizar la ubicación de mis predios y unidades en un mapa interactivo Leaflet + OpenStreetMap
- **Para** evitar errores de digitación manual de coordenadas GPS
- **Trazabilidad:** `RF-01`, `ADR-020` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado el formulario de predio/unidad, cuando el usuario hace clic sobre el mapa OSM, entonces se actualizan `latitud` y `longitud` y el marcador queda persistido al guardar.
  2. **Error:** Dado un valor fuera de rango (`lat < -90` o `> 90`), cuando intenta guardar, entonces el sistema rechaza con `422`.
  3. **Vacío:** Dado un predio sin coordenadas registradas, cuando abre el mapa, entonces centra en Santander (San Gil) con aviso de ubicación pendiente.
  4. **Permisos:** Dado un `operario_campo`, cuando visualiza el mapa de su predio, entonces solo puede consultar marcadores (sin arrastrar ni guardar cambios).

### `HU-006` — Catálogos agronómicos cerrados y tabla configurable de conversión SI
- **Como** `tecnico_agronomo` o `admin_productor`
- **Quiero** gestionar especies, variedades, etapas fenológicas, labores, insumos y unidades regionales (`ha`, `fanegada`, `carga_125kg`, `canastilla`)
- **Para** garantizar cero texto libre (`RN-01`) y conversiones auditables al Sistema Internacional (`RNF-09`)
- **Trazabilidad:** `RF-10`, `RN-01`, `RNF-09`, `ADR-006`, `ADR-017` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado el seed inicial desde *"Una huerta para todos"* y referencias citadas ICA/Agrosavia/Cenicafé, cuando el técnico consulta catálogos o agrega una nueva unidad regional, entonces todos los formularios operativos la ofrecen inmediatamente.
  2. **Error:** Dado un intento de crear una especie con `dist_planta_m <= 0` o un insumo sin `registro_ica` único, cuando guarda, entonces el servidor rechaza con `409`/`422`.
  3. **Vacío:** Dado un filtro de búsqueda sin coincidencias en catálogos, cuando consulta, entonces ve estado `Empty` con botón `Limpiar filtros`.
  4. **Permisos:** Dado un `operario_campo`, cuando abre catálogos o intenta modificar un factor de conversión, entonces solo puede leer y cualquier mutación retorna `403`.

### `HU-007` — Visualización de clima local referencial (Open-Meteo) en el panel
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** consultar las condiciones climáticas actuales del predio mediante el widget Open-Meteo
- **Para** apoyar la planeación diaria de labores sin afectar el cálculo normativo de GDD
- **Trazabilidad:** `ADR-014` | **Prioridad:** `P1`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un predio con coordenadas válidas, cuando carga `/dashboard`, entonces el widget muestra temperatura y precipitación actual con etiqueta clara `"Referencial Open-Meteo"`.
  2. **Error / Partial:** Dado un timeout o caída de Open-Meteo, cuando carga `/dashboard`, entonces el widget muestra estado `Partial/Stale` con botón `Reintentar` sin bloquear el resto del panel.
  3. **Vacío:** Dado un predio sin coordenadas GPS, cuando carga el widget, entonces muestra estado `Empty` indicando configurar ubicación en `/predios`.
  4. **Permisos:** Dado un usuario autenticado del predio, cuando visualiza el clima, entonces el widget usa únicamente coordenadas del predio permitido.

---

## Épica 3 — Planificación Productiva, Labores Híbridas y Jornada del Operario

### `HU-008` — Cálculo automático de densidad de siembra y capacidad instalada
- **Como** `tecnico_agronomo` o `admin_productor`
- **Quiero** calcular automáticamente plantas por área, bolsas de sustrato por `m³` o colmenas por apiario al planificar un ciclo
- **Para** dimensionar correctamente cada unidad sin hojas de cálculo manuales
- **Trazabilidad:** `RF-02`, `ADR-005`, `ADR-017` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una unidad de `10.000 m²` y Café Colombia (`1.40 m × 1.30 m`) o Pimentón (`0.40 m × 1.00 m`), cuando ejecuta el cálculo `RF-02`, entonces la función pura devuelve la población exacta (`5.495` o `25.000` plantas) coincidiendo con los casos calculados a mano.
  2. **Error:** Dada una especie con distancias faltantes o capacidad `<= 0`, cuando invoca el cálculo, entonces muestra error `422` indicando completar el catálogo.
  3. **Vacío:** Dada una unidad sin ciclos activos, cuando entra a `/ciclos`, entonces ve estado `Empty` con CTA `+ Planificar ciclo`.
  4. **Permisos:** Dado un `operario_campo`, cuando consulta un ciclo, entonces visualiza la densidad recomendada en solo lectura (`403` si intenta crear ciclos).

### `HU-009` — Cronograma fenológico dinámico y soporte multi-cosecha para `perennes`
- **Como** `tecnico_agronomo` o `admin_productor`
- **Quiero** generar el cronograma de etapas fenológicas desde `fecha_inicio` y soportar múltiples cosechas en ciclos `perennes`
- **Para** proyectar ventanas de manejo y recolección tanto en transitorios como en café perenne
- **Trazabilidad:** `RF-05`, `ADR-005` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un ciclo de Pimentón (`100–120 d`) o Café (`es_multicosecha = true`), cuando se crea con `fecha_inicio`, entonces calcula automáticamente las fechas de cada etapa fenológica y `fecha_cosecha_estimada` en `America/Bogota`.
  2. **Error:** Dada una especie sin etapas fenológicas configuradas, cuando intenta crear el ciclo, entonces recibe alerta clara `422`.
  3. **Vacío:** Dado un predio sin ciclos en el año filtrado, cuando consulta `/ciclos`, entonces se muestra estado `Empty`.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta editar fechas de un ciclo, entonces la UI oculta edición y el servidor retorna `403`.

### `HU-010` — Cálculo dinámico de Grados Día de Desarrollo (GDD) y ajuste de fecha de cosecha
- **Como** `tecnico_agronomo`
- **Quiero** que el sistema acumule GDD diarios a partir de `T_min` y `T_max` reales de los resúmenes diarios y ajuste `fecha_cosecha_estimada`
- **Para** anticipar adelantos o retrasos térmicos de la cosecha
- **Trazabilidad:** `RF-18`, `ADR-004`, `ADR-017` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una serie de resúmenes diarios de temperatura (`t_min`, `t_max`) y `t_base_c` de la especie, cuando se calcula `GDD_dia = max(0, ((t_max + t_min)/2) - t_base_c)`, entonces `gdd_acumulados` coincide exactamente con el cálculo manual y actualiza `fecha_cosecha_estimada`.
  2. **Error:** Dada una temperatura media diaria menor a `t_base_c`, cuando se calcula, entonces aporta exactamente `0` GDD (nunca negativo).
  3. **Vacío:** Dado un ciclo sin lecturas térmicas registradas aún, cuando consulta el avance GDD, entonces muestra `0 GDD` y conserva la fecha base del cronograma `RF-05`.
  4. **Permisos:** Dado un usuario de otro predio, cuando consulta GDD del ciclo, entonces recibe `0` filas / `403`.

### `HU-011` — Registro de labores culturales con modalidad de pago híbrida
- **Como** `admin_productor`, `tecnico_agronomo` u `operario_campo`
- **Quiero** registrar labores culturales desde catálogo cerrado soportando pago `por_hora`, `por_jornal` o `destajo_kg`
- **Para** reflejar fielmente la operación rural colombiana y acumular costos en `NUMERIC` COP
- **Trazabilidad:** `RF-19`, `RF-37`, `RN-01`, `ADR-006` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un ciclo activo, cuando se registra una labor de recolección `destajo_kg` (`100 kg × $900`) o limpieza `por_jornal` (`2 jornales × $80.000`), entonces PostgreSQL persiste `costo_mano_obra_cop` exacto en `NUMERIC` y aparece en verde en el calendario.
  2. **Error:** Dada una cantidad `<= 0` o un `labor_codigo` inexistente en catálogo, cuando envía, entonces el servidor rechaza con `422`.
  3. **Vacío:** Dado un ciclo sin labores registradas, cuando abre el historial, entonces ve estado `Empty` con acción `+ Registrar labor`.
  4. **Permisos:** Dado un `operario_campo`, cuando registra una labor propia, entonces puede crearla sin visualizar tarifas ni montos COP (`RNF-13`), y no puede modificar labores de otros operarios (`403`).

### `HU-012` — Vista móvil `"Mi Jornada Operativa"` (`4"`) con cola offline idempotente
- **Como** `operario_campo` en finca con conectividad intermitente
- **Quiero** operar desde un teléfono de `4"` con alto contraste solar y encolar labores/plagas sin internet
- **Para** registrar mi trabajo diario sin perder datos ni duplicar registros al reconectar
- **Trazabilidad:** `RNF-05`, `RNF-08`, `RNF-12`, `RNF-18`, `ADR-008` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un `operario_campo` sin conexión en `/operario`, cuando registra una labor o plaga, entonces se guarda en Pinia persistido con `client_uuid` único y badge `"Pendiente de sincronizar"`, sincronizándose una sola vez al volver la señal.
  2. **Error / Reintento:** Dado un reenvío duplicado del mismo `client_uuid`, cuando llega a PostgreSQL, entonces la restricción `UNIQUE(client_uuid)` evita duplicados (`RNF-18`).
  3. **Vacío:** Dado un operario sin tareas programadas para hoy, cuando abre `/operario`, entonces ve estado `Empty` claro y accesos rápidos a registrar labor/cosecha.
  4. **Permisos:** Dado un `operario_campo` en `/operario`, cuando intenta navegar manualmente a `/finanzas` o `/usuarios`, entonces el router y RLS bloquean el acceso (`403`).

---

## Épica 4 — Cosechas, Autorización de Despacho, Clientes, Ventas y Finanzas

### `HU-013` — Registro operativo de cosecha separado de ventas
- **Como** `operario_campo`, `tecnico_agronomo` o `admin_productor`
- **Quiero** registrar pesajes físicos de cosecha (`cantidad_kg`, `calidad`, `grado_madurez`) en la tabla independiente `cosechas`
- **Para** capturar recolección en campo sin exponer precios ni datos comerciales
- **Trazabilidad:** `RF-38`, `RNF-13`, `ADR-002`, `ADR-008`, `ADR-019` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un `operario_campo` en un ciclo activo, cuando registra `125 kg`, calidad `Primera` y madurez `maduro_consumo`, entonces se crea la cosecha con `despacho_autorizado = false` y cero campos monetarios visibles.
  2. **Error:** Dada una `cantidad_kg <= 0` o calidad fuera del catálogo cerrado, cuando guarda, entonces recibe `422`.
  3. **Vacío:** Dado un ciclo sin cosechas, cuando consulta la pestaña Cosechas, entonces se muestra estado `Empty`.
  4. **Permisos:** Dado un `operario_campo`, cuando consulta cosechas o intenta consultar `ventas` por API, entonces ve únicamente `cosechas` y recibe `0` filas / `403` en `ventas`.

### `HU-014` — Autorización única de despacho validando madurez (`RF-06`) y carencia (`RF-26`)
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** ejecutar la autorización de despacho en servidor antes de habilitar cualquier venta
- **Para** impedir automáticamente salidas de producto inmaduro o dentro del periodo de carencia ICA
- **Trazabilidad:** `RF-06`, `RF-26`, `RN-02`, `ADR-019` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una cosecha con `grado_madurez` compatible y `fecha_despacho > max(fecha_liberacion_carencia)`, cuando ejecuta `autorizar_despacho`, entonces retorna `200 OK` y habilita la cosecha para venta.
  2. **Error (Madurez / Carencia):** Dada una cosecha con `grado_madurez = 'inmaduro'` o con carencia activa, cuando ejecuta `autorizar_despacho`, entonces PostgreSQL responde `409` (`MADUREZ_NO_APTA` o `CARENCIA_ACTIVA` con fecha exacta de liberación) y mantiene `despacho_autorizado = false`.
  3. **Vacío:** Dado un predio sin cosechas pendientes de despacho, cuando abre la bandeja, entonces muestra estado `Empty`.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta invocar `autorizar_despacho`, entonces el servidor responde `403`.

### `HU-015` — Gestión de clientes y registro de ventas trazables (`RF-31`, `RF-36`)
- **Como** `admin_productor`
- **Quiero** gestionar mi directorio de clientes y registrar ventas sobre cosechas autorizadas convirtiendo unidades comerciales (`kg`, `carga_125kg`, `canastilla`)
- **Para** controlar ingresos reales por lote sin complejidad de facturación electrónica DIAN
- **Trazabilidad:** `RF-31`, `RF-36`, `RNF-09`, `RNF-13`, `ADR-013` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una cosecha con `despacho_autorizado = true` y un cliente registrado, cuando el `admin_productor` vende `15 cargas de 125 kg` a `$17.120/kg`, entonces el sistema normaliza a `1.875 kg` y persiste `ingreso_total_cop = 32100000.00` en `NUMERIC`.
  2. **Error:** Dada una cosecha sin `despacho_autorizado = true` o una cantidad superior al saldo disponible de la cosecha, cuando intenta registrar venta, entonces el servidor rechaza con `409`.
  3. **Vacío:** Dado un predio sin ventas registradas, cuando abre `/cosechas-ventas`, entonces muestra estado `Empty` con CTA `+ Nueva venta`.
  4. **Permisos:** Dado un `tecnico_agronomo` u `operario_campo`, cuando intenta leer o escribir `clientes` o `ventas`, entonces RLS bloquea completamente (`0` filas / `403`).

### `HU-016` — Tablero financiero gerencial: Margen Neto (`RF-13`) y Punto de Equilibrio (`RF-30`)
- **Como** `admin_productor`
- **Quiero** visualizar el margen de contribución neto y el punto de equilibrio en `COP/kg` por ciclo, lote y sector
- **Para** tomar decisiones de precio y control de costos con precisión exacta
- **Trazabilidad:** `RF-13`, `RF-30`, `RN-05`, `RNF-13`, `ADR-006`, `ADR-011` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un ciclo con ventas, mano de obra, insumos aplicados y costos IoT, cuando consulta `/finanzas`, entonces el servidor devuelve en `NUMERIC` el desglose exacto de costos, `margen_neto_cop` y `punto_equilibrio_cop_kg` coincidiendo con las funciones puras.
  2. **Error / Borde:** Dado un ciclo con `0 kg` cosechados, cuando calcula punto de equilibrio, entonces retorna `null` (`"Sin cosecha registrada"`) sin división por cero ni `NaN`.
  3. **Vacío:** Dado un periodo sin ciclos cerrados ni activos, cuando consulta `/finanzas`, entonces muestra estado `Empty`.
  4. **Permisos:** Dado un `tecnico_agronomo` u `operario_campo`, cuando intenta navegar a `/finanzas` o consultar `vw_rentabilidad_ciclos`, entonces recibe `403` / `0` filas.

---

## Épica 5 — Inventario Fitosanitario FIFO, EPP, Plagas y Calidad de Agua

### `HU-017` — Inventario de insumos ICA con control FIFO y bloqueo de vencidos
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** registrar entradas de insumos por lote con fecha de vencimiento y controlar descuentos automáticos en orden FIFO
- **Para** evitar el uso de agroquímicos vencidos y mantener saldos reales
- **Trazabilidad:** `RF-15`, `RF-16`, `RN-03` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dados dos lotes vigentes del mismo insumo con distinta fecha de vencimiento, cuando se descuenta consumo, entonces el sistema consume primero el lote que vence antes (FIFO) y registra `movimientos_inventario`.
  2. **Error:** Dado un intento de consumir un lote con `fecha_vencimiento < hoy` o cantidad mayor al stock vigente, cuando se ejecuta, entonces PostgreSQL rechaza con `409` (`INSUMO_VENCIDO` o `STOCK_INSUFICIENTE`).
  3. **Vacío:** Dado un predio sin lotes de inventario cargados, cuando entra a `/inventario-epp`, entonces muestra estado `Empty` con CTA `+ Registrar ingreso`.
  4. **Permisos:** Dado un `operario_campo`, cuando consulta inventario, entonces solo ve disponibilidad sin costos unitarios y no puede crear ingresos (`403`).

### `HU-018` — Alertas preventivas de vencimiento de insumos (`< 30 días`) *on-read*
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** recibir alertas in-app automáticas cuando un lote de insumo esté a menos de 30 días de vencer
- **Para** rotar o dar de baja productos antes de su expiración sin depender de cron jobs de pago
- **Trazabilidad:** `RF-16`, `RF-39`, `ADR-004`, `ADR-018` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un lote con `fecha_vencimiento` dentro de los próximos 29 días y stock `> 0`, cuando se consulta inventario o dashboard, entonces `evaluar_alertas_on_read` genera/actualiza la alerta en `alertas` y muestra badge de advertencia.
  2. **Error:** Dada una fecha de vencimiento ya pasada, cuando evalúa, entonces clasifica el lote como `Vencido (Bloqueado)` con alerta crítica.
  3. **Vacío:** Dado que todos los lotes vencen en `>= 30 días`, cuando consulta, entonces muestra `0` alertas de vencimiento.
  4. **Permisos:** Dado un usuario de otro predio, cuando consulta alertas, entonces no ve lotes ajenos.

### `HU-019` — Gestión de kits EPP y bloqueo universal ante EPP vencido
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** asignar y controlar la vigencia de kits EPP de todo el personal que aplica agroquímicos
- **Para** impedir en base de datos cualquier aplicación con EPP vencido, sin excepciones por rol
- **Trazabilidad:** `RF-28`, `RN-03` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un operario con kit EPP vigente, cuando se consulta `/inventario-epp`, entonces aparece habilitado con fecha de vencimiento en `America/Bogota`.
  2. **Error:** Dada una `fecha_vencimiento < fecha_entrega` al registrar kit, cuando guarda, entonces recibe `422`.
  3. **Vacío:** Dado un operario sin kit EPP asignado, cuando se revisa su perfil operativo, entonces aparece marcado como `"Sin EPP vigente (Bloqueado para aplicaciones)"`.
  4. **Permisos:** Dado un `operario_campo`, cuando consulta EPP, entonces ve únicamente su propio kit y no puede editar su fecha de vencimiento (`403`).

### `HU-020` — Registro de incidencias fitosanitarias (`RF-17`) y calidad de agua (`RF-33`)
- **Como** `operario_campo` (plagas) o `tecnico_agronomo` (plagas y análisis de agua)
- **Quiero** reportar plagas/enfermedades en campo (con soporte offline) y resultados de laboratorio de agua de riego
- **Para** disparar alertas tempranas ante umbral de daño económico o agua no apta para BPA
- **Trazabilidad:** `RF-17`, `RF-33`, `RF-39`, `RNF-05` | **Prioridad:** `P1`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un análisis de agua con coliformes fuera de norma o una incidencia de plaga severidad `critica`, cuando se guarda, entonces el sistema marca `apta_riego = false` / severidad crítica y crea una alerta en `alertas`.
  2. **Error:** Dado un `pH` fuera del rango físico `0–14` o fecha futura inválida, cuando envía, entonces el servidor rechaza con `422`.
  3. **Vacío:** Dado un predio sin reportes sanitarios o análisis de agua, cuando abre la pestaña, entonces muestra estado `Empty`.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta registrar un análisis de laboratorio de agua, entonces el botón está oculto y la BD responde `403` (sí puede reportar plagas).

---

## Épica 6 — Libro Oficial ICA Inmutable, Residuos y Reporte PDF (`RF-32`)

### `HU-021` — Registro transaccional de aplicaciones sanitarias y encadenamiento SHA-256
- **Como** `tecnico_agronomo`, `admin_productor` u `operario_campo` (con EPP vigente)
- **Quiero** registrar una aplicación agroquímica que valide EPP, descuente stock FIFO, calcule carencia y cree asiento inmutable SHA-256
- **Para** cumplir estrictamente `RN-02`, `RN-03` y `RNF-06` en una sola transacción atómica
- **Trazabilidad:** `RF-12`, `RF-15`, `RF-26`, `RF-28`, `RN-02`, `RN-03` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un aplicador con EPP vigente y lote de insumo válido con stock, cuando invoca `registrar_aplicacion_sanitaria`, entonces descuenta FIFO, calcula `fecha_liberacion_carencia`, inserta el asiento SHA-256 en `libro_oficial_ica` y pinta de amarillo el calendario (`RN-06`).
  2. **Error:** Dado EPP vencido (incluso si el aplicador es `admin_productor`), lote vencido o stock insuficiente, cuando intenta aplicar, entonces toda la transacción hace rollback retornando `409` (`EPP_VENCIDO`/`INSUMO_VENCIDO`/`STOCK_INSUFICIENTE`).
  3. **Vacío:** Dado un ciclo sin aplicaciones sanitarias, cuando abre `/libro-ica`, entonces muestra estado `Empty` `"Libre de aplicaciones químicas"`.
  4. **Permisos:** Dado un usuario de otro predio, cuando intenta registrar una aplicación sobre el ciclo, entonces RLS/RPC responde `403`.

### `HU-022` — Inmutabilidad *append-only*, nota correctiva y verificador de cadena SHA-256
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** verificar criptográficamente la cadena de hashes del Libro Oficial ICA y registrar notas correctivas sin editar ni borrar asientos previos
- **Para** demostrar integridad regulatoria real ante auditorías del ICA
- **Trazabilidad:** `RF-12`, `RNF-06` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una unidad con asientos encadenados íntegros, cuando ejecuta `verificar_cadena_ica`, entonces devuelve `cadena_valida: true` y renderiza sello visual de integridad verificado en servidor.
  2. **Error (Alteración / Mutación):** Dado un intento de `UPDATE`/`DELETE` sobre `libro_oficial_ica`, PostgreSQL lo rechaza (`LIBRO_ICA_INMUTABLE`); si se altera un registro por fuera del flujo normal, `verificar_cadena_ica` devuelve `cadena_valida: false` señalando el `primer_asiento_alterado_id`.
  3. **Vacío:** Dada una unidad sin asientos en el libro ICA, cuando ejecuta verificación, entonces informa `0 asientos registrados`.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta emitir una nota correctiva del libro ICA, entonces recibe `403`.

### `HU-023` — Registro de triple lavado y disposición de envases (`RF-29`)
- **Como** `operario_campo`, `tecnico_agronomo` o `admin_productor`
- **Quiero** documentar triple lavado, perforado y entrega de envases vacíos vinculándolos a cada aplicación química
- **Para** completar la trazabilidad ambiental exigida por BPA y el reporte ICA
- **Trazabilidad:** `RF-29`, `RF-12` | **Prioridad:** `P1`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dada una aplicación sanitaria registrada, cuando se ingresa confirmación de triple lavado/perforado, cantidad y centro de acopio, entonces se persiste y genera asiento encadenado en `libro_oficial_ica`.
  2. **Error:** Dada una cantidad de envases `<= 0` o sin confirmación de triple lavado, cuando envía, entonces el servidor rechaza con `422`.
  3. **Vacío:** Dada una aplicación sin disposición de envases registrada, cuando se visualiza el libro, entonces muestra badge `"Envase pendiente de disposición"`.
  4. **Permisos:** Dado un usuario de otro predio, cuando intenta vincular envases a la aplicación, entonces recibe `403`.

### `HU-024` — Generación y descarga del Reporte Oficial PDF ICA (`RF-32` con `pdf-lib`)
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** descargar un reporte oficial en PDF (y CSV complementario) consolidando aplicaciones, EPP, triple lavado, agua, cosechas y verificación SHA-256
- **Para** entregar documentación auditable en inspecciones ICA sin crear usuarios externos
- **Trazabilidad:** `RF-32`, `RNF-06`, `ADR-017`, `ADR-020` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un predio con datos en el rango de fechas elegido, cuando solicita descarga PDF, entonces la Edge Function `generar-reporte-ica-pdf` construye el archivo con `pdf-lib` y lo descarga con cabecera `X-ICA-Chain-Valid: true`.
  2. **Error:** Dado un rango invertido (`fecha_desde > fecha_hasta`), cuando solicita el reporte, entonces responde `422` en español.
  3. **Vacío:** Dado un rango de fechas sin eventos sanitarios, cuando solicita el reporte, entonces genera constancia PDF indicando `"0 aplicaciones registradas en el periodo"` sin fallar.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta invocar `generar-reporte-ica-pdf`, entonces la Edge Function responde `403`.

---

## Épica 7 — Agrotrónica IoT, Simulador Node, Calendario y Alertas In-App

### `HU-025` — Gestión de dispositivos, sensores, calibración remota y umbrales (`RF-22`, `RF-34`, `RF-35`)
- **Como** `admin_productor` o `tecnico_agronomo`
- **Quiero** registrar dispositivos IoT con `X-Device-Key` hasheada, ajustar `factor_calibracion` y parametrizar umbrales por unidad
- **Para** controlar el comportamiento agrotrónico sin reprogramar nodos ni quemar valores en código
- **Trazabilidad:** `RF-22`, `RF-34`, `RF-35`, `RNF-15`, `ADR-009`, `ADR-010` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Cuando `admin_productor` registra un dispositivo, el sistema muestra su `X-Device-Key` **una única vez**, persiste solo su hash SHA-256 y expone los umbrales actualizados en `GET /functions/v1/iot-configuracion`.
  2. **Error:** Dado un umbral inválido (`valor_minimo >= valor_maximo`), cuando guarda, entonces el servidor rechaza con `422`.
  3. **Vacío:** Dada una unidad sin dispositivos IoT asignados, cuando abre `/telemetria`, entonces muestra estado `Empty` con CTA `+ Registrar dispositivo`.
  4. **Permisos:** Dado un `operario_campo`, cuando intenta editar umbrales o rotar la clave de un dispositivo, entonces recibe `403`.

### `HU-026` — Ingesta IoT segura (`401`/`403`), idempotente (`lecturaId`) y detección de anomalías *on-ingest*
- **Como** `nodo_iot_system` (`simulador/` Node)
- **Quiero** enviar lotes de lecturas y eventos de actuación autenticados con `X-Device-Key` e identificados por `lecturaId` único
- **Para** registrar riego/microclima/apicultura, calcular costos IoT y disparar alertas de fuga (`RF-23`), choque térmico (`RF-24`), estrés apícola (`RF-09`) y geofencing (`RF-25`) sin duplicados
- **Trazabilidad:** `RF-07`, `RF-08`, `RF-09`, `RF-23`, `RF-24`, `RF-25`, `RNF-18`, `ADR-010` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un lote válido con `X-Device-Key` correcta, cuando se envía a `ingest-telemetria-iot`, entonces persiste lecturas, actualiza `telemetria_resumenes_diarios`, calcula costo de actuación en `NUMERIC` y genera alertas críticas si hay fuga (`caudal > 0` con válvula cerrada), choque térmico (`> 26 °C`), `> 300 Hz > 10 min` o GPS `> 50 m`.
  2. **Error / Idempotencia:** Dado un reenvío del mismo `lecturaId`, cuando ingresa el lote, entonces se ignora el duplicado (`duplicadas_ignoradas: 1`); si falla Zod, retorna `400`.
  3. **Vacío:** Dado un lote con `lecturas: []` y `eventos_actuacion: []`, cuando se envía, entonces Zod rechaza con `400`.
  4. **Permisos (`401`/`403`):** Dada una petición sin `X-Device-Key` o clave desconocida → `401`; dada una clave válida intentando escribir para otro `dispositivo_id` → `403`.

### `HU-027` — Simulador Node autónomo offline (`RF-20`) y visor Leaflet de geofencing (`RF-25`)
- **Como** equipo técnico y `admin_productor`
- **Quiero** ejecutar el simulador Node (riego, hongos, colmena) con buffer offline/reintentos y visualizar en Leaflet el radio de geofencing (`50 m`) de cada apiario
- **Para** validar autonomía rural y seguridad apícola sin hardware físico ESP32
- **Trazabilidad:** `RF-20`, `RF-25`, `RNF-03`, `RNF-11`, `ADR-015`, `ADR-016` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Cuando se corta conectividad durante la ejecución de `simulador/`, el nodo sigue aplicando umbrales cacheados, acumula lecturas en memoria con `lecturaId` y sincroniza el lote completo al reconectar; si la colmena sale `> 50 m`, el mapa Leaflet marca la posición en rojo fuera del círculo de `50 m`.
  2. **Error:** Si Supabase `dev` devuelve `5xx`/timeout transitorio, el simulador aplica *backoff* y reintenta sin perder lecturas ni duplicarlas.
  3. **Vacío:** Dada una finca sin unidades de tipo `apicultura`, cuando abre el mapa geofencing, entonces muestra estado `Empty` `"Sin apiarios registrados"`.
  4. **Permisos:** Dado un `operario_campo`, cuando consulta el mapa geofencing, entonces visualiza alertas en solo lectura sin poder modificar el radio (`403`).

### `HU-028` — Calendario semafórico completo (`RN-06`) y bandeja de alertas in-app (`/notifications`)
- **Como** usuario autenticado del predio
- **Quiero** consultar un calendario codificado en Verde, Amarillo y Rojo y gestionar mis alertas en `/notifications`
- **Para** visualizar en un solo lugar labores, carencias activas y alertas críticas IoT/sanitarias
- **Trazabilidad:** `RF-11`, `RF-39`, `RN-06`, `ADR-018` | **Prioridad:** `P0`
- **Criterios de aceptación (BDD):**
  1. **Camino feliz:** Dado un predio con labores (Verde `#2E7D32`), aplicaciones en carencia (Amarillo `#F9A825`) y alertas críticas IoT o cosechas inminentes (Rojo `#D32F2F`), cuando abre `/calendario` y `/notifications`, entonces todos los eventos respetan los 3 colores exactos, zona horaria `America/Bogota` y permite marcar alertas como leídas.
  2. **Error:** Si falla la consulta al servidor, muestra estado `Error` con botón `Reintentar` (jamás sustituye por datos ficticios).
  3. **Vacío:** Dado un mes sin eventos o `0` alertas no leídas, muestra estado `Empty` diferenciado.
  4. **Permisos:** Dado un usuario del Predio A, cuando consulta `/notifications` o `/calendario`, entonces ve únicamente alertas y eventos del Predio A.
