-- =============================================================================
-- SENAagro — Migración 001: Núcleo Relacional 3FN en PostgreSQL 15+ Estándar
-- Arquitectura Opción A (0 % vendor lock-in: sin auth.users ni auth.uid())
-- Compatible con cualquier instancia PostgreSQL 15+ (Supabase, Neon, RDS, Docker)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Catálogo territorial DANE (Santander / Colombia)
CREATE TABLE IF NOT EXISTS departamentos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo_dane TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS municipios (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  departamento_id BIGINT NOT NULL REFERENCES departamentos(id) ON DELETE RESTRICT,
  codigo_dane TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  es_por_defecto BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (departamento_id, nombre)
);

CREATE INDEX IF NOT EXISTS municipios_departamento_id_idx ON municipios (departamento_id);

-- 2. Perfiles de usuarios y autenticación propia (4 roles oficiales, sin superadmin)
CREATE TABLE IF NOT EXISTS perfiles_usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_completo TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('admin_productor', 'tecnico_agronomo', 'operario_campo', 'nodo_iot_system')),
  telefono TEXT,
  fecha_vencimiento_epp DATE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS perfiles_usuarios_rol_idx ON perfiles_usuarios (rol);
CREATE INDEX IF NOT EXISTS perfiles_usuarios_activo_idx ON perfiles_usuarios (activo);

-- 3. Sesiones revocables (Refresh Tokens hasheados con SHA-256)
CREATE TABLE IF NOT EXISTS sesiones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_origen TEXT,
  expira_en TIMESTAMPTZ NOT NULL,
  revocado_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sesiones_usuario_id_idx ON sesiones (usuario_id);
CREATE INDEX IF NOT EXISTS sesiones_expira_en_idx ON sesiones (expira_en);

-- 4. Predios (SI estricto: area_total_m2, tarifas en NUMERIC COP)
CREATE TABLE IF NOT EXISTS predios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_ica TEXT,
  nombre TEXT NOT NULL,
  departamento_id BIGINT REFERENCES departamentos(id) ON DELETE SET NULL,
  municipio_id BIGINT REFERENCES municipios(id) ON DELETE SET NULL,
  departamento TEXT NOT NULL DEFAULT 'Santander',
  municipio TEXT NOT NULL DEFAULT 'San Gil',
  ubicacion TEXT,
  altitud_msnm NUMERIC(8, 2),
  area_total_m2 NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (area_total_m2 >= 0),
  latitud NUMERIC(9, 6),
  longitud NUMERIC(9, 6),
  tarifa_kwh_cop NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tarifa_kwh_cop >= 0),
  tarifa_m3_agua_cop NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tarifa_m3_agua_cop >= 0),
  propietario_id UUID REFERENCES perfiles_usuarios(id) ON DELETE SET NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS predios_propietario_id_idx ON predios (propietario_id);
CREATE INDEX IF NOT EXISTS predios_departamento_id_idx ON predios (departamento_id);
CREATE INDEX IF NOT EXISTS predios_municipio_id_idx ON predios (municipio_id);
CREATE INDEX IF NOT EXISTS predios_activo_idx ON predios (activo);

-- 5. Unidades productivas multisector (4 discriminadores oficiales)
CREATE TABLE IF NOT EXISTS unidades_productivas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  predio_id UUID NOT NULL REFERENCES predios(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo_explotacion TEXT NOT NULL CHECK (tipo_explotacion IN ('hortalizas', 'hongos', 'apicultura', 'perennes')),
  area_m2 NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (area_m2 >= 0),
  capacidad_valor NUMERIC(14, 2),
  unidad_medida TEXT NOT NULL DEFAULT 'm2',
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'en_carencia', 'inactiva')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (predio_id, codigo)
);

CREATE INDEX IF NOT EXISTS unidades_productivas_predio_id_idx ON unidades_productivas (predio_id);
CREATE INDEX IF NOT EXISTS unidades_productivas_tipo_idx ON unidades_productivas (tipo_explotacion);

-- 6. Asignación multi-predio y relevos con historial (activo = false preserva trazabilidad)
CREATE TABLE IF NOT EXISTS usuarios_predios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  predio_id UUID NOT NULL REFERENCES predios(id) ON DELETE CASCADE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  asignado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  desactivado_en TIMESTAMPTZ,
  UNIQUE (usuario_id, predio_id)
);

CREATE INDEX IF NOT EXISTS usuarios_predios_usuario_id_idx ON usuarios_predios (usuario_id);
CREATE INDEX IF NOT EXISTS usuarios_predios_predio_id_idx ON usuarios_predios (predio_id);

-- 7. Bitácora transversal de auditoría
CREATE TABLE IF NOT EXISTS auditoria (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id UUID REFERENCES perfiles_usuarios(id) ON DELETE SET NULL,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id TEXT,
  datos_antes JSONB,
  datos_despues JSONB,
  ip_origen TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auditoria_usuario_id_idx ON auditoria (usuario_id);
CREATE INDEX IF NOT EXISTS auditoria_entidad_idx ON auditoria (entidad, entidad_id);
CREATE INDEX IF NOT EXISTS auditoria_creado_en_idx ON auditoria (creado_en DESC);

-- 8. Bandeja in-app de alertas (canal oficial sin Telegram)
CREATE TABLE IF NOT EXISTS alertas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  predio_id UUID NOT NULL REFERENCES predios(id) ON DELETE CASCADE,
  unidad_id UUID REFERENCES unidades_productivas(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL,
  severidad TEXT NOT NULL CHECK (severidad IN ('info', 'advertencia', 'critica')),
  titulo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  origen_tabla TEXT,
  origen_id TEXT,
  leida BOOLEAN NOT NULL DEFAULT FALSE,
  leida_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS alertas_predio_id_idx ON alertas (predio_id);
CREATE INDEX IF NOT EXISTS alertas_unidad_id_idx ON alertas (unidad_id);
CREATE INDEX IF NOT EXISTS alertas_no_leidas_idx ON alertas (predio_id, leida) WHERE leida = FALSE;
