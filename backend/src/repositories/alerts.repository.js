import { query } from '../config/db.js';

const ALERT_COLUMNS = `
  a.id, a.predio_id, a.unidad_id, a.tipo, a.severidad,
  a.titulo, a.mensaje, a.origen_tabla, a.origen_id,
  a.leida, a.leida_en, a.creado_en,
  p.nombre AS predio_nombre,
  u.nombre AS unidad_nombre
`;

export async function listAlerts({ user, leida, severidad, predio_id, unidad_id, page = 1, limit = 20 }) {
  const conditions = [];
  const params = [];

  params.push(user.id);
  conditions.push(`(
    p.propietario_id = $${params.length}
    OR EXISTS (
      SELECT 1 FROM usuarios_predios up
      WHERE up.predio_id = p.id AND up.usuario_id = $${params.length} AND up.activo = TRUE
    )
  )`);

  if (leida !== undefined) {
    params.push(Boolean(leida));
    conditions.push(`a.leida = $${params.length}`);
  }

  if (severidad) {
    params.push(String(severidad).toLowerCase());
    conditions.push(`a.severidad = $${params.length}`);
  }

  if (predio_id) {
    params.push(predio_id);
    conditions.push(`a.predio_id = $${params.length}`);
  }

  if (unidad_id) {
    params.push(unidad_id);
    conditions.push(`a.unidad_id = $${params.length}`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * limit;

  const countRes = await query(
    `
    SELECT COUNT(*)::int AS total
    FROM alertas a
    JOIN predios p ON p.id = a.predio_id
    ${whereClause}
    `,
    params
  );

  const listParams = [...params, limit, offset];
  const { rows } = await query(
    `
    SELECT ${ALERT_COLUMNS}
    FROM alertas a
    JOIN predios p ON p.id = a.predio_id
    LEFT JOIN unidades_productivas u ON u.id = a.unidad_id
    ${whereClause}
    ORDER BY a.creado_en DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  return {
    items: rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function findAlertById(id, user) {
  const { rows } = await query(
    `
    SELECT ${ALERT_COLUMNS}
    FROM alertas a
    JOIN predios p ON p.id = a.predio_id
    LEFT JOIN unidades_productivas u ON u.id = a.unidad_id
    WHERE a.id = $1
      AND (
        p.propietario_id = $2
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = p.id AND up.usuario_id = $2 AND up.activo = TRUE
        )
      )
    LIMIT 1
    `,
    [id, user.id]
  );

  return rows[0] || null;
}

export async function markAlertAsRead(id, user) {
  const { rows } = await query(
    `
    UPDATE alertas a
    SET leida = TRUE,
        leida_en = CASE WHEN a.leida THEN COALESCE(a.leida_en, NOW()) ELSE NOW() END
    FROM predios p
    WHERE a.id = $1
      AND p.id = a.predio_id
      AND (
        p.propietario_id = $2
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = p.id AND up.usuario_id = $2 AND up.activo = TRUE
        )
      )
    RETURNING a.id, a.predio_id, a.unidad_id, a.tipo, a.severidad,
              a.titulo, a.mensaje, a.origen_tabla, a.origen_id,
              a.leida, a.leida_en, a.creado_en
    `,
    [id, user.id]
  );

  return rows[0] || null;
}

export default {
  listAlerts,
  findAlertById,
  markAlertAsRead
};
