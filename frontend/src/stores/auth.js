import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { supabase } from '@/services/supabase'
import { normalizeLoginEmail } from '@/services/mappers'

export const SESSION_KEY = 'agrogestion.session.v1'

function mapPerfilToSessionUser(perfil, farmIds = []) {
  if (!perfil) return null
  return {
    id: perfil.id,
    authUserId: perfil.auth_user_id || null,
    name: perfil.nombre_completo,
    email: perfil.correo,
    role: String(perfil.rol || '').toUpperCase(),
    eppExpiresAt: perfil.fecha_vencimiento_epp || null,
    active: perfil.activo !== false,
    farms: farmIds
  }
}

async function fetchPerfilConPredios(authUser) {
  if (!authUser) return null

  const { data: perfil, error } = await supabase
    .from('perfiles_usuarios')
    .select('id, auth_user_id, nombre_completo, correo, rol, fecha_vencimiento_epp, activo')
    .or(`auth_user_id.eq.${authUser.id},correo.ilike.${authUser.email}`)
    .maybeSingle()

  if (error || !perfil || perfil.activo === false) return null

  // Si auth_user_id aún estaba nulo, lo enlazamos ahora
  if (!perfil.auth_user_id) {
    await supabase
      .from('perfiles_usuarios')
      .update({ auth_user_id: authUser.id })
      .eq('id', perfil.id)
  }

  const { data: asignaciones } = await supabase
    .from('usuarios_predios')
    .select('predio_id')
    .eq('usuario_id', perfil.id)
    .eq('activo', true)

  const farmIds = (asignaciones || []).map((row) => row.predio_id)
  return mapPerfilToSessionUser(perfil, farmIds)
}

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref(null)
  const ready = ref(false)

  function persistSession(user, remember = true) {
    if (!user) {
      localStorage.removeItem(SESSION_KEY)
      sessionStorage.removeItem(SESSION_KEY)
      return
    }
    const payload = JSON.stringify({ userId: user.id, user })
    if (remember) {
      localStorage.setItem(SESSION_KEY, payload)
      sessionStorage.removeItem(SESSION_KEY)
    } else {
      sessionStorage.setItem(SESSION_KEY, payload)
      localStorage.removeItem(SESSION_KEY)
    }
  }

  async function restore(forceVerify = false) {
    if (ready.value && !forceVerify) return currentUser.value

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        const mappedUser = await fetchPerfilConPredios(session.user)
        currentUser.value = mappedUser
        persistSession(mappedUser, true)
      } else {
        const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          currentUser.value = parsed?.user?.active !== false ? parsed.user : null
        }
      }
    } catch (error) {
      console.error('Error restaurando sesión con Supabase:', error)
      currentUser.value = null
    } finally {
      ready.value = true
    }

    return currentUser.value
  }

  async function login(identifier, password, remember = true) {
    const cleanIdentifier = String(identifier ?? '').trim()
    if (!cleanIdentifier || !password) {
      throw new Error('Ingresa tu correo y contraseña.')
    }

    const email = normalizeLoginEmail(cleanIdentifier)
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: String(password)
    })

    if (error) {
      throw new Error(error.message === 'Invalid login credentials'
        ? 'Correo o contraseña incorrectos.'
        : error.message)
    }

    const mappedUser = await fetchPerfilConPredios(data.user)
    if (!mappedUser) {
      await supabase.auth.signOut()
      throw new Error('Tu usuario no tiene un perfil activo en SENAagro. Contacta al administrador.')
    }

    persistSession(mappedUser, Boolean(remember))
    currentUser.value = mappedUser
    ready.value = true
    return mappedUser
  }

  async function logout() {
    currentUser.value = null
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    await supabase.auth.signOut()
  }

  const isAuthenticated = computed(() => Boolean(currentUser.value))
  return { currentUser, ready, isAuthenticated, restore, login, logout }
})
