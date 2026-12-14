import { query } from '../config/db.js';

export async function findUserByEmail(correo) {
  const { rows } = await query(
    `
    SELECT id, nombre_completo, correo, password_hash, rol, telefono,
           fecha_vencimiento_epp, activo, creado_en, actualizado_en
    FROM perfiles_usuarios
    WHERE LOWER(correo) = LOWER($1)
    LIMIT 1
    `,
    [correo]
  );
  return rows[0] || null;
}

export async function findUserById(id) {
  const { rows } = await query(
    `
    SELECT id, nombre_completo, correo, password_hash, rol, telefono,
           fecha_vencimiento_epp, activo, creado_en, actualizado_en
    FROM perfiles_usuarios
    WHERE id = $1
    LIMIT 1
    `,
    [id]
  );
  return rows[0] || null;
}

export async function findUserFarmIds(userId) {
  const { rows } = await query(
    `
    SELECT predio_id
    FROM usuarios_predios
    WHERE usuario_id = $1 AND activo = TRUE
    `,
    [userId]
  );
  return rows.map((row) => row.predio_id);
}

export async function createSession({ usuarioId, refreshTokenHash, expiraEn, userAgent = null, ipOrigen = null }) {
  const { rows } = await query(
    `
    INSERT INTO sesiones (usuario_id, refresh_token_hash, expira_en, user_agent, ip_origen)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, usuario_id, expira_en, creado_en
    `,
    [usuarioId, refreshTokenHash, expiraEn, userAgent, ipOrigen]
  );
  return rows[0];
}

export async function findActiveSessionByHash(refreshTokenHash) {
  const { rows } = await query(
    `
    SELECT id, usuario_id, refresh_token_hash, expira_en, revocado_en
    FROM sesiones
    WHERE refresh_token_hash = $1
      AND revocado_en IS NULL
      AND expira_en > NOW()
    LIMIT 1
    `,
    [refreshTokenHash]
  );
  return rows[0] || null;
}

export async function revokeSessionByHash(refreshTokenHash) {
  await query(
    `
    UPDATE sesiones
    SET revocado_en = NOW()
    WHERE refresh_token_hash = $1 AND revocado_en IS NULL
    `,
    [refreshTokenHash]
  );
}

export async function revokeAllUserSessions(usuarioId) {
  await query(
    `
    UPDATE sesiones
    SET revocado_en = NOW()
    WHERE usuario_id = $1 AND revocado_en IS NULL
    `,
    [usuarioId]
  );
}

export async function updateUserPassword(usuarioId, passwordHash) {
  await query(
    `
    UPDATE perfiles_usuarios
    SET password_hash = $2, actualizado_en = NOW()
    WHERE id = $1
    `,
    [usuarioId, passwordHash]
  );
}

export async function logAudit({
  usuarioId = null,
  accion,
  entidad,
  entidadId = null,
  datosAntes = null,
  datosDespues = null,
  ipOrigen = null
}) {
  try {
    await query(
      `
      INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, datos_antes, datos_despues, ip_origen)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
      `,
      [
        usuarioId,
        accion,
        entidad,
        entidadId ? String(entidadId) : null,
        datosAntes ? JSON.stringify(datosAntes) : null,
        datosDespues ? JSON.stringify(datosDespues) : null,
        ipOrigen
      ]
    );
  } catch {
    // La auditoría no debe tumbar un login si aún no se ejecuta migración en un entorno parcial
  }
}

export default {
  findUserByEmail,
  findUserById,
  findUserFarmIds,
  createSession,
  findActiveSessionByHash,
  revokeSessionByHash,
  revokeAllUserSessions,
  updateUserPassword,
  logAudit
};
