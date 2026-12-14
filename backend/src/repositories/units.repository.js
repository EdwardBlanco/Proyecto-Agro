import { query } from '../config/db.js';

const UNIT_COLUMNS = `
  u.id, u.predio_id, u.codigo, u.nombre, u.tipo_explotacion,
  u.area_m2, u.capacidad_valor, u.unidad_medida, u.estado,
  u.creado_en, u.actualizado_en,
  p.nombre AS predio_nombre
`;

export async function listUnits({ user, predio_id, tipo_explotacion, estado, q, page = 1, limit = 20 }) {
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

  if (predio_id) {
    params.push(predio_id);
    conditions.push(`u.predio_id = $${params.length}`);
  }

  if (tipo_explotacion) {
    params.push(String(tipo_explotacion).toLowerCase());
    conditions.push(`u.tipo_explotacion = $${params.length}`);
  }

  if (estado) {
    params.push(String(estado).toLowerCase());
    conditions.push(`u.estado = $${params.length}`);
  }

  if (q) {
    params.push(`%${String(q).trim()}%`);
    conditions.push(`(u.codigo ILIKE $${params.length} OR u.nombre ILIKE $${params.length})`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * limit;

  const countRes = await query(
    `
    SELECT COUNT(*)::int AS total
    FROM unidades_productivas u
    JOIN predios p ON p.id = u.predio_id
    ${whereClause}
    `,
    params
  );

  const listParams = [...params, limit, offset];
  const { rows } = await query(
    `
    SELECT ${UNIT_COLUMNS}
    FROM unidades_productivas u
    JOIN predios p ON p.id = u.predio_id
    ${whereClause}
    ORDER BY u.nombre ASC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  return {
    items: rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function findUnitById(id, user) {
  const { rows } = await query(
    `
    SELECT ${UNIT_COLUMNS}
    FROM unidades_productivas u
    JOIN predios p ON p.id = u.predio_id
    WHERE u.id = $1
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

export async function findAccessibleFarmById(predioId, userId) {
  const { rows } = await query(
    `
    SELECT p.id, p.nombre, p.activo
    FROM predios p
    WHERE p.id = $1
      AND (
        p.propietario_id = $2
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = p.id AND up.usuario_id = $2 AND up.activo = TRUE
        )
      )
    LIMIT 1
    `,
    [predioId, userId]
  );

  return rows[0] || null;
}

export async function createUnit(payload) {
  const { rows } = await query(
    `
    INSERT INTO unidades_productivas (
      predio_id, codigo, nombre, tipo_explotacion,
      area_m2, capacidad_valor, unidad_medida, estado
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, predio_id, codigo, nombre, tipo_explotacion,
              area_m2, capacidad_valor, unidad_medida, estado,
              creado_en, actualizado_en
    `,
    [
      payload.predio_id,
      payload.codigo,
      payload.nombre,
      payload.tipo_explotacion,
      payload.area_m2 ?? 0,
      payload.capacidad_valor ?? null,
      payload.unidad_medida ?? 'm2',
      payload.estado ?? 'activa'
    ]
  );

  return rows[0];
}

export async function updateUnit(id, payload, userId) {
  const allowed = [
    'codigo',
    'nombre',
    'tipo_explotacion',
    'area_m2',
    'capacidad_valor',
    'unidad_medida',
    'estado'
  ];

  const updates = [];
  const params = [];

  for (const key of allowed) {
    if (payload[key] !== undefined) {
      params.push(payload[key]);
      updates.push(`${key} = $${params.length}`);
    }
  }

  if (updates.length === 0) {
    return findUnitById(id, { id: userId });
  }

  updates.push('actualizado_en = NOW()');
  params.push(id, userId);

  const { rows } = await query(
    `
    UPDATE unidades_productivas u
    SET ${updates.join(', ')}
    FROM predios p
    WHERE u.id = $${params.length - 1}
      AND p.id = u.predio_id
      AND (
        p.propietario_id = $${params.length}
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = p.id AND up.usuario_id = $${params.length} AND up.activo = TRUE
        )
      )
    RETURNING u.id, u.predio_id, u.codigo, u.nombre, u.tipo_explotacion,
              u.area_m2, u.capacidad_valor, u.unidad_medida, u.estado,
              u.creado_en, u.actualizado_en
    `,
    params
  );

  return rows[0] || null;
}

export default {
  listUnits,
  findUnitById,
  findAccessibleFarmById,
  createUnit,
  updateUnit
};
