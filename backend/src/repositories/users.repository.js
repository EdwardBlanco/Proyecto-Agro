import { query, withTransaction } from '../config/db.js';

export async function listUsers({ rol, activo, q, page = 1, limit = 20 }) {
  const conditions = [];
  const params = [];

  if (rol) {
    params.push(String(rol).toLowerCase());
    conditions.push(`u.rol = $${params.length}`);
  }
  if (activo !== undefined) {
    params.push(Boolean(activo));
    conditions.push(`u.activo = $${params.length}`);
  }
  if (q) {
    params.push(`%${String(q).trim()}%`);
    conditions.push(`(u.nombre_completo ILIKE $${params.length} OR u.correo ILIKE $${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (page - 1) * limit;

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM perfiles_usuarios u ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const { rows } = await query(
    `
    SELECT u.id, u.nombre_completo, u.correo, u.rol, u.telefono,
           u.fecha_vencimiento_epp, u.activo, u.creado_en, u.actualizado_en,
           COALESCE(
             ARRAY_AGG(up.predio_id) FILTER (WHERE up.activo = TRUE),
             ARRAY[]::uuid[]
           ) AS predios_asignados
    FROM perfiles_usuarios u
    LEFT JOIN usuarios_predios up ON up.usuario_id = u.id
    ${whereClause}
    GROUP BY u.id
    ORDER BY u.nombre_completo ASC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  return {
    items: rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function findUserByIdWithFarms(id) {
  const { rows } = await query(
    `
    SELECT u.id, u.nombre_completo, u.correo, u.rol, u.telefono,
           u.fecha_vencimiento_epp, u.activo, u.creado_en, u.actualizado_en,
           COALESCE(
             ARRAY_AGG(up.predio_id) FILTER (WHERE up.activo = TRUE),
             ARRAY[]::uuid[]
           ) AS predios_asignados
    FROM perfiles_usuarios u
    LEFT JOIN usuarios_predios up ON up.usuario_id = u.id
    WHERE u.id = $1
    GROUP BY u.id
    LIMIT 1
    `,
    [id]
  );
  return rows[0] || null;
}

export async function createUserWithFarms({
  nombreCompleto,
  correo,
  passwordHash,
  rol,
  telefono = null,
  fechaVencimientoEpp = null,
  activo = true,
  prediosAsignados = []
}) {
  return withTransaction(async (client) => {
    const inserted = await client.query(
      `
      INSERT INTO perfiles_usuarios (
        nombre_completo, correo, password_hash, rol, telefono, fecha_vencimiento_epp, activo
      )
      VALUES ($1, LOWER($2), $3, $4, $5, $6, $7)
      RETURNING id, nombre_completo, correo, rol, telefono, fecha_vencimiento_epp, activo, creado_en, actualizado_en
      `,
      [nombreCompleto, correo, passwordHash, rol, telefono, fechaVencimientoEpp, activo]
    );

    const user = inserted.rows[0];
    const uniqueFarms = Array.from(new Set(prediosAsignados || []));

    for (const predioId of uniqueFarms) {
      await client.query(
        `
        INSERT INTO usuarios_predios (usuario_id, predio_id, activo)
        VALUES ($1, $2, TRUE)
        ON CONFLICT (usuario_id, predio_id) DO UPDATE
        SET activo = TRUE, desactivado_en = NULL
        `,
        [user.id, predioId]
      );
    }

    return {
      ...user,
      predios_asignados: uniqueFarms
    };
  });
}

export async function updateUserWithFarms(id, fields, prediosAsignados) {
  return withTransaction(async (client) => {
    const updates = [];
    const params = [];

    if (fields.nombre_completo !== undefined) {
      params.push(fields.nombre_completo);
      updates.push(`nombre_completo = $${params.length}`);
    }
    if (fields.correo !== undefined) {
      params.push(fields.correo);
      updates.push(`correo = LOWER($${params.length})`);
    }
    if (fields.rol !== undefined) {
      params.push(fields.rol);
      updates.push(`rol = $${params.length}`);
    }
    if (fields.telefono !== undefined) {
      params.push(fields.telefono);
      updates.push(`telefono = $${params.length}`);
    }
    if (fields.fecha_vencimiento_epp !== undefined) {
      params.push(fields.fecha_vencimiento_epp);
      updates.push(`fecha_vencimiento_epp = $${params.length}`);
    }
    if (fields.activo !== undefined) {
      params.push(fields.activo);
      updates.push(`activo = $${params.length}`);
    }

    if (updates.length > 0) {
      updates.push('actualizado_en = NOW()');
      params.push(id);
      const res = await client.query(
        `
        UPDATE perfiles_usuarios
        SET ${updates.join(', ')}
        WHERE id = $${params.length}
        RETURNING id
        `,
        params
      );
      if (res.rowCount === 0) return null;
    }

    if (Array.isArray(prediosAsignados)) {
      const targetSet = new Set(prediosAsignados);
      const current = await client.query(
        'SELECT id, predio_id, activo FROM usuarios_predios WHERE usuario_id = $1',
        [id]
      );
      const currentMap = new Map(current.rows.map((r) => [r.predio_id, r]));

      for (const predioId of targetSet) {
        const row = currentMap.get(predioId);
        if (row) {
          if (!row.activo) {
            await client.query(
              'UPDATE usuarios_predios SET activo = TRUE, desactivado_en = NULL WHERE id = $1',
              [row.id]
            );
          }
        } else {
          await client.query(
            'INSERT INTO usuarios_predios (usuario_id, predio_id, activo) VALUES ($1, $2, TRUE)',
            [id, predioId]
          );
        }
      }

      for (const row of current.rows) {
        if (!targetSet.has(row.predio_id) && row.activo) {
          await client.query(
            'UPDATE usuarios_predios SET activo = FALSE, desactivado_en = NOW() WHERE id = $1',
            [row.id]
          );
        }
      }
    }

    const updated = await client.query(
      `
      SELECT u.id, u.nombre_completo, u.correo, u.rol, u.telefono,
             u.fecha_vencimiento_epp, u.activo, u.creado_en, u.actualizado_en,
             COALESCE(
               ARRAY_AGG(up.predio_id) FILTER (WHERE up.activo = TRUE),
               ARRAY[]::uuid[]
             ) AS predios_asignados
      FROM perfiles_usuarios u
      LEFT JOIN usuarios_predios up ON up.usuario_id = u.id
      WHERE u.id = $1
      GROUP BY u.id
      `,
      [id]
    );
    return updated.rows[0] || null;
  });
}

export default {
  listUsers,
  findUserByIdWithFarms,
  createUserWithFarms,
  updateUserWithFarms
};
