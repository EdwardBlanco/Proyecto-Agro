# Mapa de Procesos y Flujos Críticos (`docs/product/mapa-de-procesos.md`)

- **Versión:** `1.0 (Release 1 TO-BE)` | **Fecha:** `2026-11-30`
- **Propósito:** Definir los procesos operativos esperados por rol y las secuencias transaccionales críticas entre Frontend (Vue 3/Quasar), PostgreSQL/RLS (Supabase), Edge Functions (Deno) y el Simulador IoT (Node).

---

## 1. Flujo General de Operación por Rol (TO-BE)

```mermaid
flowchart TD
    subgraph ADMIN["admin_productor (Gestión Integral y Finanzas)"]
        A1([Inicia sesión Supabase Auth]) --> A2[Gestiona Predios, Unidades Leaflet y Usuarios]
        A2 --> A3[Configura Catálogos, Tarifas COP, Umbrales y Dispositivos IoT]
        A3 --> A4[Registra Clientes y Ventas sobre Cosechas Autorizadas]
        A4 --> A5[Consulta Margen Neto, Punto Equilibrio y PDF Oficial ICA]
    end

    subgraph TEC["tecnico_agronomo (Agronomía, BPA e IoT — Sin Finanzas)"]
        T1([Inicia sesión Supabase Auth]) --> T2[Planifica Ciclos, Densidad RF-02, Fenología RF-05 y GDD]
        T2 --> T3[Gestiona Inventario FIFO, Kits EPP, Plagas y Calidad de Agua]
        T3 --> T4[Prescribe Aplicaciones, Calibra Sensores y Emite PDF ICA]
    end

    subgraph OPE["operario_campo (Mi Jornada Operativa Móvil 4 pulg — Sin Finanzas)"]
        O1([Inicia sesión en móvil]) --> O2[Consulta tareas del día en Calendario Verde/Amarillo/Rojo]
        O2 --> O3[Registra Labores Híbridas y Plagas — Online u Offline UUID]
        O3 --> O4[Ejecuta Aplicaciones Prescritas con EPP Vigente y Triple Lavado]
        O4 --> O5[Registra Pesaje Físico de Cosecha en kg sin ver precios]
    end

    subgraph IOT["nodo_iot_system (Simulador Node Autónomo)"]
        I1([Polling GET iot-configuracion con X-Device-Key]) --> I2[Cachea umbrales y calibración local]
        I2 --> I3[Decide riego / clima localmente incluso sin red RF-20]
        I3 --> I4[Envía lote idempotente POST ingest-telemetria-iot]
    end

    A3 -. "Asigna predios y EPP" .-> O1
    T3 -. "Prescribe y calibra" .-> O4
    O5 -. "Cosecha en kg" .-> A4
    I4 -. "Alertas rojas + GDD + Costos IoT" .-> A5
```

---

## 2. Secuencia Crítica 1 — Autorización Unificada de Despacho (`RF-06` + `RF-26`) y Venta (`RF-31`)

```mermaid
sequenceDiagram
    actor Op as operario_campo
    actor Adm as admin_productor
    participant FE as Frontend Quasar
    participant DB as PostgreSQL RLS + RPC

    Op->>FE: Registra pesaje físico (cosechas: kg, calidad, grado_madurez)
    FE->>DB: INSERT INTO cosechas (sin precios)
    DB-->>FE: 201 Created (despacho_autorizado = false)

    Adm->>FE: Solicita Autorizar Despacho y Registrar Venta
    FE->>DB: POST /rest/v1/rpc/autorizar_despacho(cosecha_id, fecha_despacho)
    DB->>DB: 1. Consultar max(fecha_liberacion_carencia) del ciclo (RF-26)
    alt fecha_despacho <= fecha_liberacion_carencia
        DB-->>FE: 409 CARENCIA_ACTIVA (fecha_liberacion_carencia)
        FE-->>Adm: Banner rojo con fecha exacta de liberación
    else Sin carencia activa
        DB->>DB: 2. Validar grado_madurez vs clasificacion_climaterica (RF-06)
        alt Producto inmaduro o incompatible
            DB-->>FE: 409 MADUREZ_NO_APTA
            FE-->>Adm: Alerta logística bloqueando salida
        else Apto y libre de carencia
            DB->>DB: UPDATE cosechas SET despacho_autorizado = true + auditoria
            DB-->>FE: 200 OK (autorizado: true)
            Adm->>FE: Registra venta (cliente_id, unidad comercial, precio COP)
            FE->>DB: INSERT INTO ventas (NUMERIC COP, RLS solo admin_productor)
            DB-->>FE: 201 Created (actualiza vw_rentabilidad_ciclos)
        end
    end
```

---

## 3. Secuencia Crítica 2 — Cadena Sanitaria ICA (`EPP → FIFO → Carencia → Libro SHA-256 → PDF`)

```mermaid
sequenceDiagram
    actor User as Operario / Técnico
    participant FE as Frontend Quasar
    participant RPC as RPC registrar_aplicacion_sanitaria
    participant DB as PostgreSQL (Triggers + pgcrypto)
    participant Edge as Edge generar-reporte-ica-pdf (pdf-lib)

    User->>FE: Completa formulario aplicación sanitaria (catálogos cerrados RN-01)
    FE->>RPC: POST /rest/v1/rpc/registrar_aplicacion_sanitaria
    RPC->>DB: Validar kit EPP vigente del aplicador (todos los roles)
    alt EPP vencido o inexistente
        DB-->>FE: 409 EPP_VENCIDO
    else EPP vigente
        RPC->>DB: Bloquear lotes inventario_lotes FIFO (FOR UPDATE)
        alt Lote vencido o stock insuficiente
            DB-->>FE: 409 INSUMO_VENCIDO / STOCK_INSUFICIENTE
        else Stock válido
            DB->>DB: Descontar FIFO + insertar movimientos_inventario
            DB->>DB: Calcular fecha_liberacion_carencia = fecha + PC_dias
            DB->>DB: Lock último asiento libro_oficial_ica (FOR UPDATE)
            DB->>DB: hash_actual = SHA-256(payload_canonico || hash_anterior)
            DB->>DB: INSERT libro_oficial_ica (append-only) + INSERT auditoria
            DB-->>FE: 201 Created (hash_actual, fecha_liberacion_carencia)
        end
    end

    User->>FE: Solicita descarga PDF Oficial ICA (RF-32)
    FE->>Edge: POST /functions/v1/generar-reporte-ica-pdf (JWT + predio + fechas)
    Edge->>DB: Ejecutar verificar_cadena_ica + consultar consolidado BPA
    Edge->>Edge: Maquetar PDF con pdf-lib + sello SHA-256
    Edge-->>FE: 200 OK (application/pdf + X-ICA-Chain-Valid)
```

---

## 4. Secuencia Crítica 3 — Ingesta Agrotrónica IoT Offline, Reglas *On-Ingest* y Alertas In-App

```mermaid
sequenceDiagram
    participant Sim as simulador/ Node (RF-20)
    participant Cfg as Edge iot-configuracion
    participant Ing as Edge ingest-telemetria-iot
    participant DB as PostgreSQL (RLS/Triggers)
    participant FE as Frontend (/notifications y /calendario)

    Sim->>Cfg: GET ?dispositivo_id=... (Header: X-Device-Key)
    Cfg->>DB: Validar hash(X-Device-Key) vs dispositivos_iot
    alt Clave ausente/inválida o ajena
        Cfg-->>Sim: 401 Unauthorized / 403 Forbidden
    else Autorizado
        Cfg-->>Sim: 200 OK (umbrales, calibración, geofence, firmware_version)
    end

    Note over Sim: Corte de red rural: decide apertura/cierre local<br/>y encola lecturas con UUID lecturaId único

    Sim->>Ing: POST lote lecturas + eventos_actuacion (X-Device-Key)
    Ing->>Ing: Validar payload con Zod
    Ing->>DB: INSERT telemetria_lecturas ON CONFLICT (lectura_id) DO NOTHING
    Ing->>DB: UPSERT telemetria_resumenes_diarios + recalcular GDD (RF-18)
    Ing->>DB: Evaluar fuga (RF-23), choque térmico (RF-24), >300Hz >10m (RF-09), Haversine >50m (RF-25)
    opt Alguna anomalía detectada
        Ing->>DB: INSERT INTO alertas (severidad = 'critica')
    end
    Ing->>DB: INSERT actuadores_eventos -> trigger calcula m3, kWh y costo NUMERIC
    Ing-->>Sim: 200 OK (insertadas, duplicadas_ignoradas, alertas_generadas)

    FE->>DB: Consulta alertas + vw_calendario_semaforico
    DB-->>FE: Badge rojo en /notifications y evento #D32F2F en calendario
```

---

## 5. Secuencia Crítica 4 — Ciclo Productivo, Labores Híbridas y Rentabilidad (`RF-19`, `RF-13`, `RF-30`)

```mermaid
flowchart LR
    C1[Ciclo Productivo\ntipo_explotacion + especie] --> L1[Labores Culturales\npor_hora / por_jornal / destajo_kg]
    C1 --> A1[Aplicaciones Sanitarias\nCosto insumos FIFO]
    C1 --> I1[Actuadores IoT\nCosto agua m3 + energía kWh]
    C1 --> H1[Cosechas físicas\nTotal kg recolectados]
    H1 -->|autorizar_despacho OK| V1[Ventas\nIngresos NUMERIC COP]

    L1 --> FIN["vw_rentabilidad_ciclos\n(Exclusivo admin_productor)"]
    A1 --> FIN
    I1 --> FIN
    H1 --> FIN
    V1 --> FIN

    FIN --> KPI1["Margen Neto COP\nIngresos - Costos Directos"]
    FIN --> KPI2["Punto de Equilibrio\nCostos Directos / kg"]
```
