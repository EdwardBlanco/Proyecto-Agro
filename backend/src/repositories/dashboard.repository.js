import { query } from '../config/db.js';

export async function getDashboardCounts(user) {
  const isAdmin = user?.rol === 'admin_productor';

  const farmsRes = await query(
    `
    SELECT
      COUNT(*)::int AS total_predios,
      COUNT(*) FILTER (WHERE p.activo = TRUE)::int AS predios_activos,
      COALESCE(SUM(p.area_total_m2), 0)::numeric(14,2) AS area_total_m2
    FROM predios p
    WHERE p.propietario_id = $1
       OR EXISTS (
         SELECT 1 FROM usuarios_predios up
         WHERE up.predio_id = p.id AND up.usuario_id = $1 AND up.activo = TRUE
       )
    `,
    [user.id]
  );

  const unitsRes = await query(
    `
    SELECT COUNT(*)::int AS total_unidades
    FROM unidades_productivas u
    JOIN predios p ON p.id = u.predio_id
    WHERE p.propietario_id = $1
       OR EXISTS (
         SELECT 1 FROM usuarios_predios up
         WHERE up.predio_id = p.id AND up.usuario_id = $1 AND up.activo = TRUE
       )
    `,
    [user.id]
  );

  const alertsRes = await query(
    `
    SELECT COUNT(*)::int AS alertas_no_leidas
    FROM alertas a
    JOIN predios p ON p.id = a.predio_id
    WHERE a.leida = FALSE
      AND (
        p.propietario_id = $1
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = p.id AND up.usuario_id = $1 AND up.activo = TRUE
        )
      )
    `,
    [user.id]
  );

  let usuariosResumen = null;
  if (isAdmin) {
    const usersRes = await query(
      `
      SELECT
        COUNT(*)::int AS total_usuarios,
        COUNT(*) FILTER (WHERE activo = TRUE)::int AS usuarios_activos
      FROM perfiles_usuarios
      `
    );
    usuariosResumen = usersRes.rows[0] || { total_usuarios: 0, usuarios_activos: 0 };
  }

  return {
    predios: farmsRes.rows[0] || { total_predios: 0, predios_activos: 0, area_total_m2: '0.00' },
    unidades: unitsRes.rows[0] || { total_unidades: 0 },
    alertas: alertsRes.rows[0] || { alertas_no_leidas: 0 },
    ...(usuariosResumen ? { usuarios: usuariosResumen } : {})
  };
}

export default {
  getDashboardCounts
};
