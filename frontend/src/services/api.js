/**
 * Cliente HTTP centralizado sobre fetch para comunicarse con SENAagro Backend API (/api/v1).
 * Arquitectura Opción A (0 % vendor lock-in): sin SDK propietario de BD en el navegador.
 * Soporta sobre uniforme { ok, data/error }, timeout 15 s y refresco automático de sesión ante 401.
 */
export const API_BASE_URL = (import.meta.env?.VITE_API_URL || '/api/v1').replace(/\/+$/, '')
export const TOKEN_KEY = 'agrogestion.token.v1'
export const REFRESH_TOKEN_KEY = 'agrogestion.refreshToken.v1'
const SESSION_KEY = 'agrogestion.session.v1'
const DEFAULT_TIMEOUT_MS = 15000

let refreshInFlight = null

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

export function clearAuthToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY) || sessionStorage.getItem(REFRESH_TOKEN_KEY) || null
  } catch {
    return null
  }
}

export function setRefreshToken(token, remember = true) {
  try {
    if (!token) {
      clearRefreshToken()
      return
    }
    if (remember) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token)
      sessionStorage.removeItem(REFRESH_TOKEN_KEY)
    } else {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, token)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function clearRefreshToken() {
  try {
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  } catch {
    // Ignorar errores de almacenamiento
  }
}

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

async function parseJsonSafe(response) {
  if (response.status === 204) return null
  const contentType = response.headers?.get?.('content-type') || ''
  try {
    if (contentType.includes('application/json') || typeof response.json === 'function') {
      return await response.json()
    }
    if (typeof response.text === 'function') {
      const text = await response.text()
      return text ? JSON.parse(text) : null
    }
  } catch {
    return null
  }
  return null
}

async function tryRefreshAccessToken() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  if (!refreshInFlight) {
    const remember = Boolean(localStorage.getItem(REFRESH_TOKEN_KEY))
    refreshInFlight = fetch(buildUrl('/auth/refresh'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: refreshToken })
    })
      .then(async (res) => {
        if (!res.ok) return null
        const payload = await parseJsonSafe(res)
        const data = payload?.ok === true ? payload.data : payload?.data ?? payload
        if (data?.access_token) {
          setAuthToken(data.access_token, remember)
          if (data.refresh_token) {
            setRefreshToken(data.refresh_token, remember)
          }
          return data.access_token
        }
        return null
      })
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null
      })
  }

  return refreshInFlight
}

export async function apiRequest(endpoint, options = {}) {
  const {
    method = 'GET',
    body,
    headers: customHeaders = {},
    params,
    token: explicitToken,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAuthRefresh = false,
    signal: externalSignal,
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

  let controller = null
  let timeoutId = null
  if (!externalSignal && typeof AbortController !== 'undefined' && timeoutMs > 0) {
    controller = new AbortController()
    timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  }

  const fetchOptions = {
    method,
    headers,
    ...(externalSignal ? { signal: externalSignal } : controller ? { signal: controller.signal } : {}),
    ...restOptions
  }

  if (hasBody) {
    fetchOptions.body = isFormData || typeof body === 'string' ? body : JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(url, fetchOptions)
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }

  const isAuthEndpoint = /\/auth\/(login|refresh|logout)/i.test(String(endpoint))
  if (response.status === 401 && !skipAuthRefresh && !isAuthEndpoint && explicitToken === undefined) {
    const refreshedToken = await tryRefreshAccessToken()
    if (refreshedToken) {
      return apiRequest(endpoint, {
        ...options,
        token: refreshedToken,
        skipAuthRefresh: true
      })
    }
  }

  const payload = await parseJsonSafe(response)

  if (!response.ok || payload?.ok === false) {
    const errObj = payload?.error && typeof payload.error === 'object' ? payload.error : null
    const details = errObj?.details ?? payload?.details ?? payload?.errores ?? null
    const firstDetailMsg = Array.isArray(details) && details[0]?.mensaje ? details[0].mensaje : null
    const errorMessage =
      errObj?.message ||
      payload?.message ||
      payload?.msg ||
      firstDetailMsg ||
      `Error HTTP ${response.status}`

    const error = new Error(errorMessage)
    error.status = response.status
    error.code = errObj?.code || null
    error.details = details
    error.payload = payload
    throw error
  }

  if (payload && typeof payload === 'object') {
    if (payload.ok === true && 'data' in payload) {
      return payload.data
    }
    if (payload.status === 'success' && 'data' in payload) {
      return payload.data
    }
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

/**
 * Calcula un hash SHA-256 hexadecimal determinístico (usado en verificación local de integridad).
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
  if (import.meta.env?.MODE !== 'test' && getAuthToken()) {
    try {
      return await apiGet('/telemetria', { params: { unidad_id: unidadId, ciclo_id: cicloId } })
    } catch {
      // Módulos IoT se conectan al backend en Fase 3 (Bloque C)
    }
  }
  return {
    humedadSueloHortalizas: cicloId === 2 ? 54.0 : 37.5,
    electrovalvulaRiegoHortalizas: cicloId !== 2,
    temperaturaHongos: cicloId === 2 ? 22.4 : 21.8,
    humedadRelativaHongos: cicloId === 2 ? 78 : 84,
    nebulizadorSustratoHongos: false,
    frecuenciaAcusticaApicultura: cicloId === 2 ? 176 : 215
  }
}

export async function fetchFinanceData() {
  if (import.meta.env?.MODE !== 'test' && getAuthToken()) {
    try {
      return await apiGet('/finanzas/resumen')
    } catch {
      // Módulo Finanzas se conecta al backend en Fase 1 (Sprint 3)
    }
  }
  return {
    ingresosTotales: 0,
    costoManoObra: 0,
    costoInsumosSanitarios: 0,
    costoHidricoEnergetico: 0
  }
}

export async function fetchIcaBookData() {
  if (import.meta.env?.MODE !== 'test' && getAuthToken()) {
    try {
      return await apiGet('/libro-ica')
    } catch {
      // Módulo Libro ICA se conecta al backend en Fase 2 (Sprint 5)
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
  API_BASE_URL,
  TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  getRefreshToken,
  setRefreshToken,
  clearRefreshToken,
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
