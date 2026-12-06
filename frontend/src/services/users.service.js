import { getActivePinia } from 'pinia'
import { supabase } from '@/services/supabase'
import { setRecords } from '@/services/storage'
import { useAuthStore } from '@/stores/auth'

function mapPerfilToFrontend(perfil, asignaciones = []) {
  const activeFarms = asignaciones
    .filter((a) => a.activo !== false)
    .map((a) => a.predio_id)

  return {
    id: perfil.id,
    authUserId: perfil.auth_user_id || null,
    name: perfil.nombre_completo,
    email: perfil.correo,
    role: String(perfil.rol || '').toUpperCase(),
    eppExpiresAt: perfil.fecha_vencimiento_epp || null,
    eppStatus: perfil.fecha_vencimiento_epp && new Date(perfil.fecha_vencimiento_epp) >= new Date()
      ? 'Vigente'
      : 'Vencido / Sin registro',
    active: perfil.activo !== false,
    farms: activeFarms
  }
}

export async function fetchUsers() {
  const { data: perfiles, error } = await supabase
    .from('perfiles_usuarios')
    .select('id, auth_user_id, nombre_completo, correo, rol, fecha_vencimiento_epp, activo, creado_en')
    .order('nombre_completo', { ascending: true })

  if (error) throw new Error(error.message)

  const { data: asignaciones, error: asigError } = await supabase
    .from('usuarios_predios')
    .select('usuario_id, predio_id, activo')

  if (asigError) throw new Error(asigError.message)

  const mapped = (perfiles || []).map((p) => {
    const userAsig = (asignaciones || []).filter((a) => a.usuario_id === p.id)
    return mapPerfilToFrontend(p, userAsig)
  })

  setRecords('users', mapped)

  try {
    if (getActivePinia()) {
      const auth = useAuthStore()
      if (auth.currentUser) {
        const synced = mapped.find((u) => u.id === auth.currentUser.id)
        if (synced) auth.currentUser = synced
      }
    }
  } catch {
    // Store no activo
  }

  return mapped
}

export async function syncUserFarms(usuarioId, targetFarmIds = []) {
  const { data: actuales, error } = await supabase
    .from('usuarios_predios')
    .select('id, predio_id, activo')
    .eq('usuario_id', usuarioId)

  if (error) throw new Error(error.message)

  const targetSet = new Set(targetFarmIds)
  const actualesMap = new Map((actuales || []).map((r) => [r.predio_id, r]))

  // Activar o insertar predios seleccionados
  for (const predioId of targetSet) {
    const existing = actualesMap.get(predioId)
    if (existing) {
      if (!existing.activo) {
        await supabase
          .from('usuarios_predios')
          .update({ activo: true })
          .eq('id', existing.id)
      }
    } else {
      await supabase
        .from('usuarios_predios')
        .insert({ usuario_id: usuarioId, perfil_id: usuarioId, predio_id: predioId, activo: true })
    }
  }

  // Desactivar predios desmarcados (conservando historial de relevos)
  for (const row of actuales || []) {
    if (!targetSet.has(row.predio_id) && row.activo) {
      await supabase
        .from('usuarios_predios')
        .update({ activo: false })
        .eq('id', row.id)
    }
  }
}

export async function createUser(formUser) {
  const payload = {
    nombre_completo: String(formUser.name || '').trim(),
    correo: String(formUser.email || '').trim().toLowerCase(),
    rol: String(formUser.role || 'OPERARIO_CAMPO').toLowerCase(),
    fecha_vencimiento_epp: formUser.eppExpiresAt || null,
    activo: formUser.active !== false
  }

  const { data: creado, error } = await supabase
    .from('perfiles_usuarios')
    .insert(payload)
    .select()
    .single()

  if (error) throw new Error(error.message)

  if (Array.isArray(formUser.farms) && formUser.farms.length > 0) {
    await syncUserFarms(creado.id, formUser.farms)
  }

  await fetchUsers()
  return mapPerfilToFrontend(creado, (formUser.farms || []).map((id) => ({ predio_id: id, activo: true })))
}

export async function updateUser(id, formUser) {
  const payload = {
    ...(formUser.name !== undefined ? { nombre_completo: String(formUser.name).trim() } : {}),
    ...(formUser.email !== undefined ? { correo: String(formUser.email).trim().toLowerCase() } : {}),
    ...(formUser.role !== undefined ? { rol: String(formUser.role).toLowerCase() } : {}),
    ...(formUser.eppExpiresAt !== undefined ? { fecha_vencimiento_epp: formUser.eppExpiresAt || null } : {}),
    ...(formUser.active !== undefined ? { activo: Boolean(formUser.active) } : {})
  }

  const { data: actualizado, error } = await supabase
    .from('perfiles_usuarios')
    .update(payload)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  if (Array.isArray(formUser.farms)) {
    await syncUserFarms(id, formUser.farms)
  }

  await fetchUsers()
  return mapPerfilToFrontend(actualizado, (formUser.farms || []).map((pid) => ({ predio_id: pid, activo: true })))
}

export async function changeUserStatus(id, active) {
  const { data: actualizado, error } = await supabase
    .from('perfiles_usuarios')
    .update({ activo: Boolean(active) })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  await fetchUsers()
  return mapPerfilToFrontend(actualizado)
}

export default {
  fetchUsers,
  createUser,
  updateUser,
  changeUserStatus,
  syncUserFarms
}
