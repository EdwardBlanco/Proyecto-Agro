import { query, withTransaction } from '../config/db.js';

const PUBLIC_FARM_COLUMNS = `
  p.id, p.codigo_ica, p.nombre, p.departamento_id, p.municipio_id,
  p.departamento, p.municipio, p.ubicacion, p.altitud_msnm,
  p.area_total_m2, p.latitud, p.longitud, p.propietario_id,
  p.activo, p.creado_en, p.actualizado_en
`;

const ADMIN_FARM_COLUMNS = `
  ${PUBLIC_FARM_COLUMNS},
  p.tarifa_kwh_cop, p.tarifa_m3_agua_cop
`;

export async function listFarms({ user, activo, q, page = 1, limit = 20 }) {
  const isAdmin = user?.rol === 'admin_productor';
  const selectCols = isAdmin ? ADMIN_FARM_COLUMNS : PUBLIC_FARM_COLUMNS;
  const conditions = [];
  const params = [];

  // Aislamiento multi-predio: solo predios vinculados activamente o propios
  params.push(user.id);
  conditions.push(`(
    p.propietario_id = $${params.length}
    OR EXISTS (
      SELECT 1 FROM usuarios_predios up
      WHERE up.predio_id = p.id AND up.usuario_id = $${params.length} AND up.activo = TRUE
    )
  )`);

  if (activo !== undefined) {
    params.push(Boolean(activo));
    conditions.push(`p.activo = $${params.length}`);
  }
  if (q) {
    params.push(`%${String(q).trim()}%`);
    conditions.push(`(p.nombre ILIKE $${params.length} OR p.municipio ILIKE $${params.length} OR COALESCE(p.codigo_ica, '') ILIKE $${params.length})`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * limit;

  const countRes = await query(`SELECT COUNT(*)::int AS total FROM predios p ${whereClause}`, params);
  const listParams = [...params, limit, offset];

  const { rows } = await query(
    `
    SELECT ${selectCols}
    FROM predios p
    ${whereClause}
    ORDER BY p.nombre ASC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  return {
    items: rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function findFarmById(id, user) {
  const isAdmin = user?.rol === 'admin_productor';
  const selectCols = isAdmin ? ADMIN_FARM_COLUMNS : PUBLIC_FARM_COLUMNS;

  const { rows } = await query(
    `
    SELECT ${selectCols}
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
    [id, user.id]
  );
  return rows[0] || null;
}

export async function createFarm(payload, ownerId) {
  return withTransaction(async (client) => {
    const inserted = await client.query(
      `
      INSERT INTO predios (
        codigo_ica, nombre, departamento_id, municipio_id, departamento, municipio,
        ubicacion, altitud_msnm, area_total_m2, latitud, longitud,
        tarifa_kwh_cop, tarifa_m3_agua_cop, propietario_id, activo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING id, codigo_ica, nombre, departamento_id, municipio_id,
                departamento, municipio, ubicacion, altitud_msnm,
                area_total_m2, latitud, longitud, tarifa_kwh_cop,
                tarifa_m3_agua_cop, propietario_id, activo, creado_en, actualizado_en
      `,
      [
        payload.codigo_ica ?? null,
        payload.nombre,
        payload.departamento_id ?? null,
        payload.municipio_id ?? null,
        payload.departamento || 'Santander',
        payload.municipio || 'San Gil',
        payload.ubicacion ?? `${payload.municipio || 'San Gil'}, ${payload.departamento || 'Santander'}`,
        payload.altitud_msnm ?? null,
        payload.area_total_m2 ?? 0,
        payload.latitud ?? null,
        payload.longitud ?? null,
        payload.tarifa_kwh_cop ?? 0,
        payload.tarifa_m3_agua_cop ?? 0,
        ownerId,
        payload.activo !== false
      ]
    );

    const farm = inserted.rows[0];

    await client.query(
      `
      INSERT INTO usuarios_predios (usuario_id, predio_id, activo)
      VALUES ($1, $2, TRUE)
      ON CONFLICT (usuario_id, predio_id) DO UPDATE SET activo = TRUE, desactivado_en = NULL
      `,
      [ownerId, farm.id]
    );

    return farm;
  });
}

export async function updateFarm(id, payload, ownerId) {
  const allowed = [
    'codigo_ica',
    'nombre',
    'departamento_id',
    'municipio_id',
    'departamento',
    'municipio',
    'ubicacion',
    'altitud_msnm',
    'area_total_m2',
    'latitud',
    'longitud',
    'tarifa_kwh_cop',
    'tarifa_m3_agua_cop',
    'activo'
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
    return findFarmById(id, { id: ownerId, rol: 'admin_productor' });
  }

  updates.push('actualizado_en = NOW()');
  params.push(id, ownerId);

  const { rows } = await query(
    `
    UPDATE predios
    SET ${updates.join(', ')}
    WHERE id = $${params.length - 1}
      AND (
        propietario_id = $${params.length}
        OR EXISTS (
          SELECT 1 FROM usuarios_predios up
          WHERE up.predio_id = predios.id AND up.usuario_id = $${params.length} AND up.activo = TRUE
        )
      )
    RETURNING id, codigo_ica, nombre, departamento_id, municipio_id,
              departamento, municipio, ubicacion, altitud_msnm,
              area_total_m2, latitud, longitud, tarifa_kwh_cop,
              tarifa_m3_agua_cop, propietario_id, activo, creado_en, actualizado_en
    `,
    params
  );

  return rows[0] || null;
}

export async function listTerritorialCatalog() {
  const [depsRes, munsRes] = await Promise.all([
    query('SELECT id, codigo_dane, nombre FROM departamentos ORDER BY nombre ASC'),
    query('SELECT id, departamento_id, codigo_dane, nombre, es_por_defecto FROM municipios ORDER BY nombre ASC')
  ]);

  return {
    departamentos: depsRes.rows,
    municipios: munsRes.rows
  };
}

export default {
  listFarms,
  findFarmById,
  createFarm,
  updateFarm,
  listTerritorialCatalog
};
