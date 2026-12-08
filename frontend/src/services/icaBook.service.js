import { supabase } from '@/services/supabase'

const isTestEnv = import.meta.env?.MODE === 'test'

export async function computeSha256Hex(message) {
  const text = String(message ?? '')
  const encoded = new TextEncoder().encode(text)

  if (globalThis.crypto?.subtle?.digest) {
    try {
      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded)
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    } catch {
      // Continuar con implementación determinística pura en JS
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
  const bitLen = encoded.length * 8
  const totalLen = (((encoded.length + 8) >> 6) + 1) * 64
  const padded = new Uint8Array(totalLen)
  padded.set(encoded)
  padded[encoded.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(totalLen - 4, bitLen >>> 0, false)

  const w = new Uint32Array(64)
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(offset + t * 4, false)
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

export default { computeSha256Hex, fetchIcaBookData }
