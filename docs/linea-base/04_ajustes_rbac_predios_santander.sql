-- ============================================================================
-- PROYECTO: SENAagro - Gerencia Agropecuaria Inteligente y Trazabilidad BPA
-- ARCHIVO: 04_ajustes_rbac_predios_santander.sql
-- OBJETIVO: Aislamiento multi-admin, asignaciones/relevos por predio,
--           conclusión de labores por operario, catálogo Santander/San Gil
--           y vista cultivo -> lote -> predio.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CATÁLOGO TERRITORIAL (Escalable; inicia con Santander y San Gil)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departamentos (
  id SERIAL PRIMARY KEY,
  codigo_dane TEXT UNIQUE NOT NULL,
  nombre TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.municipios (
  id SERIAL PRIMARY KEY,
  departamento_id INTEGER NOT NULL REFERENCES public.departamentos(id) ON DELETE CASCADE,
  codigo_dane TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  UNIQUE (departamento_id, nombre)
);

ALTER TABLE public.departamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.municipios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "departamentos_select_autenticados" ON public.departamentos;
CREATE POLICY "departamentos_select_autenticados" ON public.departamentos
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "municipios_select_autenticados" ON public.municipios;
CREATE POLICY "municipios_select_autenticados" ON public.municipios
  FOR SELECT TO authenticated USING (true);

INSERT INTO public.departamentos (codigo_dane, nombre)
VALUES ('68', 'Santander')
ON CONFLICT (codigo_dane) DO NOTHING;

INSERT INTO public.municipios (departamento_id, codigo_dane, nombre)
SELECT d.id, m.codigo, m.nombre
FROM public.departamentos d
CROSS JOIN (VALUES
  ('68679', 'San Gil'),
  ('68755', 'Socorro'),
  ('68077', 'Barichara'),
  ('68217', 'Curití'),
  ('68547', 'Piedecuesta'),
  ('68001', 'Bucaramanga'),
  ('68861', 'Vélez'),
  ('68464', 'Mogotes'),
  ('68051', 'Aratoca'),
  ('68533', 'Pinchote'),
  ('68855', 'Valle de San José'),
  ('68167', 'Charalá')
) AS m(codigo, nombre)
WHERE d.codigo_dane = '68'
ON CONFLICT (codigo_dane) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. AJUSTES EN PREDIOS Y USUARIOS_PREDIOS (Relevos y titularidad)
-- ----------------------------------------------------------------------------
ALTER TABLE public.predios
  ADD COLUMN IF NOT EXISTS propietario_id UUID REFERENCES public.perfiles_usuarios(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS area_total_ha NUMERIC(10,2) CHECK (area_total_ha IS NULL OR area_total_ha > 0),
  ALTER COLUMN municipio SET DEFAULT 'San Gil',
  ALTER COLUMN departamento SET DEFAULT 'Santander',
  ALTER COLUMN activo SET DEFAULT true;

ALTER TABLE public.usuarios_predios
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

UPDATE public.usuarios_predios
SET usuario_id = COALESCE(usuario_id, perfil_id),
    perfil_id  = COALESCE(perfil_id, usuario_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_predios_unico
  ON public.usuarios_predios (usuario_id, predio_id);

-- ----------------------------------------------------------------------------
-- 3. AJUSTES EN LABORES_CULTURALES (Asignación y cierre por operario)
-- ----------------------------------------------------------------------------
ALTER TABLE public.labores_culturales
  ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'en_progreso', 'concluida')),
  ADD COLUMN IF NOT EXISTS concluida_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS asignado_por UUID REFERENCES public.perfiles_usuarios(id);

-- ----------------------------------------------------------------------------
-- 4. FUNCIONES AUXILIARES Y TRIGGERS DE INTEGRIDAD
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_current_perfil_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.perfiles_usuarios WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.user_has_predio(p_predio_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios_predios up
    JOIN public.perfiles_usuarios pu ON pu.id = COALESCE(up.usuario_id, up.perfil_id)
    WHERE pu.auth_user_id = auth.uid()
      AND up.predio_id = p_predio_id
      AND up.activo = TRUE
      AND pu.activo = TRUE
  );
$$;

-- El admin creador queda automáticamente como responsable/propietario del predio
CREATE OR REPLACE FUNCTION public.fn_predio_asignar_propietario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.propietario_id IS NULL THEN
    NEW.propietario_id := public.get_current_perfil_id();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_predio_before_insert ON public.predios;
CREATE TRIGGER trg_predio_before_insert
  BEFORE INSERT ON public.predios
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_predio_asignar_propietario();

CREATE OR REPLACE FUNCTION public.fn_predio_vincular_propietario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.propietario_id IS NOT NULL THEN
    INSERT INTO public.usuarios_predios (usuario_id, perfil_id, predio_id, activo)
    VALUES (NEW.propietario_id, NEW.propietario_id, NEW.id, TRUE)
    ON CONFLICT (usuario_id, predio_id) DO UPDATE SET activo = TRUE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_predio_after_insert ON public.predios;
CREATE TRIGGER trg_predio_after_insert
  AFTER INSERT ON public.predios
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_predio_vincular_propietario();

-- El operario_campo solo puede marcar como concluida su labor y agregar observaciones
CREATE OR REPLACE FUNCTION public.fn_labor_validar_operario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF public.get_user_role() = 'operario_campo' THEN
    IF NEW.ciclo_id IS DISTINCT FROM OLD.ciclo_id
       OR NEW.labor_id IS DISTINCT FROM OLD.labor_id
       OR NEW.labor_codigo IS DISTINCT FROM OLD.labor_codigo
       OR NEW.operario_id IS DISTINCT FROM OLD.operario_id
       OR NEW.fecha_ejecucion IS DISTINCT FROM OLD.fecha_ejecucion
       OR NEW.horas_trabajadas IS DISTINCT FROM OLD.horas_trabajadas
       OR NEW.costo_mano_obra_cop IS DISTINCT FROM OLD.costo_mano_obra_cop
       OR NEW.asignado_por IS DISTINCT FROM OLD.asignado_por THEN
      RAISE EXCEPTION 'El operario solo puede actualizar el estado a concluida y observaciones de su labor asignada.';
    END IF;

    IF NEW.estado = 'concluida' AND OLD.estado <> 'concluida' THEN
      NEW.concluida_en := COALESCE(NEW.concluida_en, now());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_labor_before_update ON public.labores_culturales;
CREATE TRIGGER trg_labor_before_update
  BEFORE UPDATE ON public.labores_culturales
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_labor_validar_operario();

-- ----------------------------------------------------------------------------
-- 5. POLÍTICAS RLS REVISADAS (Aislamiento por predio y rol)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "predios_select_asignados" ON public.predios;
DROP POLICY IF EXISTS "predios_all_admin" ON public.predios;
DROP POLICY IF EXISTS "ciclos_write_mgmt" ON public.ciclos_productivos;
DROP POLICY IF EXISTS "labores_select_predio" ON public.labores_culturales;
DROP POLICY IF EXISTS "labores_insert_todos_roles" ON public.labores_culturales;

CREATE POLICY "predios_select_asignados" ON public.predios
  FOR SELECT USING (public.user_has_predio(id));

CREATE POLICY "predios_insert_admin" ON public.predios
  FOR INSERT WITH CHECK (public.get_user_role() = 'admin_productor');

CREATE POLICY "predios_update_dueno" ON public.predios
  FOR UPDATE USING (
    public.get_user_role() = 'admin_productor'
    AND propietario_id = public.get_current_perfil_id()
  )
  WITH CHECK (
    public.get_user_role() = 'admin_productor'
    AND propietario_id = public.get_current_perfil_id()
  );

CREATE POLICY "predios_delete_dueno" ON public.predios
  FOR DELETE USING (
    public.get_user_role() = 'admin_productor'
    AND propietario_id = public.get_current_perfil_id()
  );

-- Asignación de responsables/personal: solo el admin dueño del predio gestiona usuarios_predios
CREATE POLICY "usuarios_predios_select_asignados" ON public.usuarios_predios
  FOR SELECT USING (public.user_has_predio(predio_id));

CREATE POLICY "usuarios_predios_manage_admin_dueno" ON public.usuarios_predios
  FOR ALL USING (
    public.get_user_role() = 'admin_productor'
    AND EXISTS (
      SELECT 1 FROM public.predios p
      WHERE p.id = usuarios_predios.predio_id
        AND p.propietario_id = public.get_current_perfil_id()
    )
  )
  WITH CHECK (
    public.get_user_role() = 'admin_productor'
    AND EXISTS (
      SELECT 1 FROM public.predios p
      WHERE p.id = usuarios_predios.predio_id
        AND p.propietario_id = public.get_current_perfil_id()
    )
  );

-- Perfiles visibles: propio perfil, compañeros de predios asignados, o usuarios para admin
CREATE POLICY "perfiles_select_alcance" ON public.perfiles_usuarios
  FOR SELECT TO authenticated USING (
    auth_user_id = auth.uid()
    OR public.get_user_role() = 'admin_productor'
    OR EXISTS (
      SELECT 1 FROM public.usuarios_predios up
      WHERE COALESCE(up.usuario_id, up.perfil_id) = perfiles_usuarios.id
        AND public.user_has_predio(up.predio_id)
    )
  );

-- Ciclos productivos: escritura restringida a admin y técnico en predios asignados
CREATE POLICY "ciclos_write_mgmt" ON public.ciclos_productivos
  FOR ALL USING (
    public.get_user_role() IN ('admin_productor', 'tecnico_agronomo')
    AND EXISTS (
      SELECT 1 FROM public.unidades_productivas u
      WHERE u.id = ciclos_productivos.unidad_id
        AND public.user_has_predio(u.predio_id)
    )
  )
  WITH CHECK (
    public.get_user_role() IN ('admin_productor', 'tecnico_agronomo')
    AND EXISTS (
      SELECT 1 FROM public.unidades_productivas u
      WHERE u.id = ciclos_productivos.unidad_id
        AND public.user_has_predio(u.predio_id)
    )
  );

-- Labores culturales:
-- Admin y técnico ven todas las de sus predios; operario solo las suyas asignadas
CREATE POLICY "labores_select_por_rol" ON public.labores_culturales
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.ciclos_productivos c
      JOIN public.unidades_productivas u ON u.id = c.unidad_id
      WHERE c.id = labores_culturales.ciclo_id
        AND public.user_has_predio(u.predio_id)
        AND (
          public.get_user_role() IN ('admin_productor', 'tecnico_agronomo')
          OR labores_culturales.operario_id = public.get_current_perfil_id()
        )
    )
  );

-- Solo admin y técnico crean/asignan labores en sus predios
CREATE POLICY "labores_insert_mgmt" ON public.labores_culturales
  FOR INSERT WITH CHECK (
    public.get_user_role() IN ('admin_productor', 'tecnico_agronomo')
    AND EXISTS (
      SELECT 1 FROM public.ciclos_productivos c
      JOIN public.unidades_productivas u ON u.id = c.unidad_id
      WHERE c.id = labores_culturales.ciclo_id
        AND public.user_has_predio(u.predio_id)
    )
  );

-- Admin y técnico actualizan labores de su predio; operario solo actualiza la suya
CREATE POLICY "labores_update_mgmt_y_operario" ON public.labores_culturales
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.ciclos_productivos c
      JOIN public.unidades_productivas u ON u.id = c.unidad_id
      WHERE c.id = labores_culturales.ciclo_id
        AND public.user_has_predio(u.predio_id)
        AND (
          public.get_user_role() IN ('admin_productor', 'tecnico_agronomo')
          OR labores_culturales.operario_id = public.get_current_perfil_id()
        )
    )
  );

-- ----------------------------------------------------------------------------
-- 6. VISTA CULTIVO -> LOTE/UNIDAD -> PREDIO (hereda RLS del llamador)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.vista_ciclos_predio
WITH (security_invoker = true) AS
SELECT
  cp.id AS ciclo_id,
  cp.codigo_ciclo,
  cp.especie_variedad,
  cp.fecha_inicio,
  cp.fecha_cosecha_estimada,
  cp.gdd_objetivo,
  cp.meta_produccion_kg,
  cp.estado AS estado_ciclo,
  up.id AS unidad_id,
  up.codigo AS unidad_codigo,
  up.nombre AS unidad_nombre,
  up.sector,
  p.id AS predio_id,
  p.nombre AS predio_nombre,
  p.municipio,
  p.departamento
FROM public.ciclos_productivos cp
JOIN public.unidades_productivas up ON up.id = cp.unidad_id
JOIN public.predios p ON p.id = up.predio_id;


-- 1. Asignar a Juan Camilo como propietario de las fincas semilla
UPDATE public.predios
SET propietario_id = '55555555-5555-5555-5555-555555555501'
WHERE id IN (
  '11111111-1111-1111-1111-111111111101',
  '11111111-1111-1111-1111-111111111102'
);

-- 2. Vincular perfiles a los predios en usuarios_predios
INSERT INTO public.usuarios_predios (usuario_id, perfil_id, predio_id, activo)
VALUES
  -- Juan Camilo (Admin) en ambas fincas
  ('55555555-5555-5555-5555-555555555501', '55555555-5555-5555-5555-555555555501', '11111111-1111-1111-1111-111111111101', TRUE),
  ('55555555-5555-5555-5555-555555555501', '55555555-5555-5555-5555-555555555501', '11111111-1111-1111-1111-111111111102', TRUE),
  -- Andrea (Técnico Agrónomo) asignada a Finca La Meseta (San Gil)
  ('55555555-5555-5555-5555-555555555502', '55555555-5555-5555-5555-555555555502', '11111111-1111-1111-1111-111111111101', TRUE),
  -- Johan (Operario) en Finca La Meseta y cubriendo relevo en Finca El Mirador
  ('55555555-5555-5555-5555-555555555503', '55555555-5555-5555-5555-555555555503', '11111111-1111-1111-1111-111111111101', TRUE),
  ('55555555-5555-5555-5555-555555555503', '55555555-5555-5555-5555-555555555503', '11111111-1111-1111-1111-111111111102', TRUE),
  -- Edward (Operario) asignado a Finca El Mirador (Socorro)
  ('55555555-5555-5555-5555-555555555504', '55555555-5555-5555-5555-555555555504', '11111111-1111-1111-1111-111111111102', TRUE)
ON CONFLICT (usuario_id, predio_id) DO UPDATE
SET activo = EXCLUDED.activo;

-- 3. Verificar que quedó todo enlazado
SELECT p.nombre AS predio, pu.nombre_completo, pu.rol, up.activo
FROM public.usuarios_predios up
JOIN public.predios p ON p.id = up.predio_id
JOIN public.perfiles_usuarios pu ON pu.id = up.usuario_id
ORDER BY p.nombre, pu.rol;

-- Vincular automáticamente auth.users con perfiles_usuarios cuando se cree un usuario en Auth
-- o cuando inicie sesión si ya existía el perfil por correo
CREATE OR REPLACE FUNCTION public.fn_sync_auth_user_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.perfiles_usuarios
  SET auth_user_id = NEW.id
  WHERE LOWER(correo) = LOWER(NEW.email)
    AND (auth_user_id IS NULL OR auth_user_id <> NEW.id);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_vincula_perfil ON auth.users;
CREATE TRIGGER trg_auth_user_vincula_perfil
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_auth_user_perfil();
