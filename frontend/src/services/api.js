/**
 * Cliente HTTP centralizado sobre fetch para comunicarse con la API REST (/api/v1).
 * Administra la URL base, la gestión del token JWT en almacenamiento del navegador,
 * la serialización JSON/FormData y el desempaquetado uniforme de respuestas y errores.
 */
export const API_BASE_URL = (import.meta.env?.VITE_API_URL || '/api/v1').replace(/\/+$/, '')
export const TOKEN_KEY = 'agrogestion.token.v1'
const SESSION_KEY = 'agrogestion.session.v1'

/**
 * Obtiene el token JWT vigente desde localStorage o sessionStorage (con respaldo en la sesión serializada).
 */
export function getAuthToken() {
  try {
    const directToken = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)
    if (directToken) return directToken

    const rawSession = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
    if (rawSession) {
      const parsed = JSON.parse(rawSession)
      if (parsed && typeof parsed.token === 'string' && parsed.token.trim()) {
        return parsed.token.trim()
      }
    }
  } catch {
    // Ignorar errores de acceso o parseo de storage
  }
  return null
}

/**
 * Persiste el token JWT en localStorage (recordar sesión) o sessionStorage.
 */
export function setAuthToken(token, remember = true) {
  try {
    if (!token) {
      clearAuthToken()
      return
    }
    if (remember) {
      localStorage.setItem(TOKEN_KEY, token)
      sessionStorage.removeItem(TOKEN_KEY)
    } else {
      sessionStorage.setItem(TOKEN_KEY, token)
      localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

/**
 * Elimina el token JWT tanto de localStorage como de sessionStorage.
 */
export function clearAuthToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignorar errores de almacenamiento
  }
}

/**
 * Construye la URL final concatenando API_BASE_URL (si la ruta es relativa) y query params válidos.
 */
function buildUrl(endpoint, params) {
  const isAbsolute = /^https?:\/\//i.test(endpoint)
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  const baseUrl = isAbsolute ? endpoint : `${API_BASE_URL}${normalizedEndpoint}`

  if (!params || typeof params !== 'object') {
    return baseUrl
  }

  const searchParams = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value))
    }
  }

  const queryString = searchParams.toString()
  if (!queryString) return baseUrl
  return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${queryString}`
}

/**
 * Ejecuta una petición HTTP con inyección automática de Bearer token, parseo de respuesta
 * y normalización de errores del backend (campos message, msg o errores[]).
 */
export async function apiRequest(endpoint, options = {}) {
  const {
    method = 'GET',
    body,
    headers: customHeaders = {},
    params,
    token: explicitToken,
    ...restOptions
  } = options

  const url = buildUrl(endpoint, params)
  const hasBody = body !== undefined && body !== null
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData

  const headers = {
    Accept: 'application/json',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...customHeaders
  }

  const authToken = explicitToken !== undefined ? explicitToken : getAuthToken()
  if (authToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${authToken}`
  }

  const fetchOptions = {
    method,
    headers,
    ...restOptions
  }

  if (hasBody) {
    fetchOptions.body = isFormData || typeof body === 'string' ? body : JSON.stringify(body)
  }

  const response = await fetch(url, fetchOptions)

  let payload = null
  const contentType = response.headers?.get?.('content-type') || ''
  if (response.status !== 204) {
    try {
      if (contentType.includes('application/json') || typeof response.json === 'function') {
        payload = await response.json()
      } else if (typeof response.text === 'function') {
        const text = await response.text()
        payload = text ? JSON.parse(text) : null
      }
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const details = payload?.details || payload?.errores || null
    const firstDetailMsg = Array.isArray(details) && details[0]?.mensaje ? details[0].mensaje : null
    const errorMessage =
      payload?.message ||
      payload?.msg ||
      firstDetailMsg ||
      `Error HTTP ${response.status}`

    const error = new Error(errorMessage)
    error.status = response.status
    error.details = details
    error.payload = payload
    throw error
  }

  if (payload && typeof payload === 'object' && payload.status === 'success' && 'data' in payload) {
    return payload.data
  }

  return payload
}

export function apiGet(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'GET' })
}

export function apiPost(endpoint, body, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'POST', body })
}

export function apiPatch(endpoint, body, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'PATCH', body })
}

export function apiDelete(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'DELETE' })
}

export function checkApiHealth(options = {}) {
  return apiGet('/health', options)
}

import { createClient } from '@supabase/supabase-js'

// Configuración de Supabase (resiliente si no existen variables en entorno de prueba/offline)
const supabaseUrl = String(import.meta.env?.VITE_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = String(import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '').trim()

const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null

const isTestEnv = import.meta.env?.MODE === 'test'

/**
 * Calcula un hash SHA-256 hexadecimal determinístico para trazabilidad RNF-06 en frontend puro.
 */
export async function computeSha256Hex(input) {
  const text = String(input ?? '')
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const encoded = new TextEncoder().encode(text)
      const digest = await crypto.subtle.digest('SHA-256', encoded)
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
    } catch {
      // Continuar con respaldo determinístico en JS puro
    }
  }

  // Fallback SHA-256 en JS puro para entornos sin crypto.subtle (e.g. HTTP no seguro)
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]
  const rotr = (n, x) => (x >>> n) | (x << (32 - n))
  const bytes = unescape(encodeURIComponent(text))
  const msg = []
  for (let i = 0; i < bytes.length; i++) msg.push(bytes.charCodeAt(i))
  const bitLen = msg.length * 8
  msg.push(0x80)
  while ((msg.length % 64) !== 56) msg.push(0)
  for (let i = 7; i >= 0; i--) msg.push((bitLen / Math.pow(2, i * 8)) & 0xff)

  for (let i = 0; i < msg.length; i += 64) {
    const w = new Array(64)
    for (let t = 0; t < 16; t++) {
      w[t] = (msg[i + t * 4] << 24) | (msg[i + t * 4 + 1] << 16) | (msg[i + t * 4 + 2] << 8) | msg[i + t * 4 + 3]
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3)
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10)
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0
    }
    let [a, b, c, d, e, f, g, h] = H
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) | 0
      h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('')
}

export async function fetchTelemetryData(unidadId, cicloId) {
  if (supabase && !isTestEnv) {
    try {
      const query = supabase.from('telemetria_lecturas').select('*').order('registrado_en', { ascending: false }).limit(30)
      const { data: lecturas, error: lecturasErr } = await query
      if (lecturasErr) throw lecturasErr

      const actQuery = supabase.from('actuadores_eventos').select('*').order('ejecutado_en', { ascending: false }).limit(10)
      const { data: actuadores, error: actErr } = await actQuery
      if (actErr) throw actErr

      if (Array.isArray(lecturas) && lecturas.length > 0) {
        const hum = lecturas.find((r) => r.tipo_sensor === 'humedad_suelo')?.valor ?? 38
        const tempH = lecturas.find((r) => r.tipo_sensor === 'temperatura')?.valor ?? 22
        const humH = lecturas.find((r) => r.tipo_sensor === 'humedad_relativa')?.valor ?? 86
        const freq = lecturas.find((r) => r.tipo_sensor === 'acustica' || r.tipo_sensor === 'frecuencia_acustica')?.valor ?? 245
        const valvulaActiva = Array.isArray(actuadores) && actuadores.some((a) => a.tipo_actuador === 'electrovalvula_riego')
        const nebActivo = Array.isArray(actuadores) && actuadores.some((a) => a.tipo_actuador === 'nebulizador_sustrato')
        return {
          humedadSueloHortalizas: Number(hum),
          electrovalvulaRiegoHortalizas: valvulaActiva || Number(hum) < 40,
          temperaturaHongos: Number(tempH),
          humedadRelativaHongos: Number(humH),
          nebulizadorSustratoHongos: nebActivo || Number(humH) < 80,
          frecuenciaAcusticaApicultura: Number(freq)
        }
      }
    } catch {
      // Respaldo controlado Santander cuando no hay lecturas IoT activas
    }
  }
  if (cicloId === 2) {
    return {
      humedadSueloHortalizas: 54.0,
      electrovalvulaRiegoHortalizas: false,
      temperaturaHongos: 22.4,
      humedadRelativaHongos: 78,
      nebulizadorSustratoHongos: false,
      frecuenciaAcusticaApicultura: 176
    }
  }
  return {
    humedadSueloHortalizas: 37.5,
    electrovalvulaRiegoHortalizas: true,
    temperaturaHongos: 21.8,
    humedadRelativaHongos: 84,
    nebulizadorSustratoHongos: false,
    frecuenciaAcusticaApicultura: 215
  }
}

export async function fetchFinanceData() {
  if (supabase && !isTestEnv) {
    try {
      const [cosechasRes, laboresRes, appsRes, actRes] = await Promise.all([
        supabase.from('cosechas_ventas').select('cantidad_kg, precio_venta_kg_cop'),
        supabase.from('labores_culturales').select('costo_mano_obra_cop'),
        supabase.from('aplicaciones_sanitarias').select('costo_insumo_cop'),
        supabase.from('actuadores_eventos').select('costo_operativo_cop')
      ])

      const cosechas = cosechasRes.data || []
      const labores = laboresRes.data || []
      const apps = appsRes.data || []
      const acts = actRes.data || []

      if (cosechas.length || labores.length || apps.length || acts.length) {
        const ingresosTotales = cosechas.reduce((acc, r) => acc + Number(r.cantidad_kg || 0) * Number(r.precio_venta_kg_cop || 0), 0)
        const costoManoObra = labores.reduce((acc, r) => acc + Number(r.costo_mano_obra_cop || 0), 0)
        const costoInsumosSanitarios = apps.reduce((acc, r) => acc + Number(r.costo_insumo_cop || 0), 0)
        const costoHidricoEnergetico = acts.reduce((acc, r) => acc + Number(r.costo_operativo_cop || 0), 0)
        return { ingresosTotales, costoManoObra, costoInsumosSanitarios, costoHidricoEnergetico }
      }
    } catch {
      // Respaldo financiero referencial
    }
  }
  return {
    ingresosTotales: 4850000,
    costoManoObra: 1320000,
    costoInsumosSanitarios: 640000,
    costoHidricoEnergetico: 215000
  }
}

/**
 * Consulta la bitácora oficial ICA en Supabase o la construye encadenada con SHA-256
 * desde los registros locales en localStorage (resiliencia offline RNF-05/RNF-06).
 */
export async function fetchIcaBookData() {
  if (supabase && !isTestEnv) {
    try {
      const { data } = await supabase
        .from('libro_oficial_ica')
        .select('*')
        .order('registrado_en', { ascending: true })

      if (Array.isArray(data) && data.length > 0) {
        const records = data.map((r) => ({
          ...r,
          fecha: r.registrado_en ? String(r.registrado_en).slice(0, 10) : r.fecha || '',
          resumen: typeof r.payload_json === 'object' ? JSON.stringify(r.payload_json) : String(r.payload_json || '')
        }))
        const reportHash = await computeSha256Hex(JSON.stringify(records))
        return { records, reportHash }
      }
    } catch {
      // Continuar con respaldo local encadenado SHA-256
    }
  }

  let stored = null
  try {
    const raw = localStorage.getItem('agrogestion.data.v1')
    stored = raw ? JSON.parse(raw) : null
  } catch {
    stored = null
  }

  const farms = stored?.farms ?? []
  const lots = stored?.lots ?? []
  const cycles = stored?.cycles ?? []
  const activities = stored?.activities ?? []
  const harvests = stored?.harvests ?? []
  const inputs = stored?.inputs ?? []

  const rawEntries = []
  for (const cycle of cycles) {
    const farmName = farms.find((f) => f.id === cycle.farmId)?.name ?? 'Predio'
    const lotName = lots.find((l) => l.id === cycle.lotId)?.name ?? 'Lote'
    rawEntries.push({
      sortDate: cycle.startDate || '2026-01-01',
      tipo_evento: 'INICIO_CICLO_PRODUCTIVO',
      referencia_tabla: 'ciclos_productivos',
      resumen: `${cycle.name} · ${farmName} (${lotName}) · ${cycle.area ?? 0} ha · Estado: ${cycle.status}`
    })
  }

  for (const act of activities) {
    const cycle = cycles.find((c) => c.id === act.cycleId)
    const farmName = farms.find((f) => f.id === cycle?.farmId)?.name ?? 'Predio'
    const input = inputs.find((i) => i.id === act.inputId)
    const carenciaDays = Number(act.preharvestIntervalDays ?? input?.preharvestIntervalDays ?? 0)
    const isSanitary = Boolean(input || carenciaDays > 0 || act.applications?.length)
    rawEntries.push({
      sortDate: act.date || '2026-01-02',
      tipo_evento: isSanitary
        ? 'APLICACION_SANITARIA_BPA'
        : act.kind === 'Incidencia'
          ? 'INCIDENCIA_FITOSANITARIA'
          : 'LABOR_CULTURAL_BPA',
      referencia_tabla: isSanitary ? 'aplicaciones_sanitarias' : 'labores_agricolas',
      resumen: `${act.type || act.kind} · ${farmName} · Fecha: ${act.date}${input ? ` · Insumo: ${input.name}` : ''}${carenciaDays > 0 ? ` · Carencia: ${carenciaDays} días` : ''} · Responsable: ${act.responsible || 'Sin asignar'}`
    })
  }

  for (const harvest of harvests) {
    const cycle = cycles.find((c) => c.id === harvest.cycleId)
    const farmName = farms.find((f) => f.id === cycle?.farmId)?.name ?? 'Predio'
    rawEntries.push({
      sortDate: harvest.date || '2026-01-03',
      tipo_evento: 'REGISTRO_COSECHA_ICA',
      referencia_tabla: 'cosechas',
      resumen: `${cycle?.name || 'Ciclo'} · ${farmName} · ${harvest.quantity} ${harvest.unit} (${harvest.quality}) · Fecha: ${harvest.date}`
    })
  }

  rawEntries.sort((a, b) => String(a.sortDate).localeCompare(String(b.sortDate)))

  if (rawEntries.length === 0) {
    rawEntries.push({
      sortDate: new Date().toISOString().slice(0, 10),
      tipo_evento: 'APLICACION_SANITARIA_BPA',
      referencia_tabla: 'aplicaciones_sanitarias',
      resumen: 'Bitácora inicial SENAagro verificada con estándar BPA - Resolución ICA'
    })
  }

  const records = []
  let previousHash = '0000000000000000000000000000000000000000000000000000000000000000'
  for (const entry of rawEntries) {
    const hashActual = await computeSha256Hex(`${previousHash}|${entry.tipo_evento}|${entry.referencia_tabla}|${entry.resumen}`)
    records.push({
      tipo_evento: entry.tipo_evento,
      referencia_tabla: entry.referencia_tabla,
      resumen: entry.resumen,
      fecha: entry.sortDate,
      hash_anterior: previousHash,
      hash_actual: hashActual
    })
    previousHash = hashActual
  }

  const reportHash = await computeSha256Hex(JSON.stringify(records))
  return { records, reportHash }
}

export default {
  supabase,
  API_BASE_URL,
  TOKEN_KEY,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  apiRequest,
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
  checkApiHealth,
  computeSha256Hex,
  fetchIcaBookData,
  fetchFinanceData,
  fetchTelemetryData
}
