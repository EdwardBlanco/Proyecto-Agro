/**
 * Capa de persistencia local en localStorage con reactividad Vue (ref revision) y saneamiento automático.
 * Almacena las colecciones de demostración/caché para modo offline, repara registros corruptos
 * y expone helpers CRUD e integridad referencial.
 */
import { ref } from 'vue'
import { enqueueOfflineChangeIfNeeded } from '@/stores/offlineSync'

const STORAGE_KEY = 'agrogestion.data.v1'
const revision = ref(0)
let pendingSanitizationNotice = ''

const GARBAGE_STRINGS = new Set(['undefined', 'null', 'nan', 'invalid date'])

const demoData = {
  users: [
    { id: 'user-admin', name: 'Laura Mendoza', email: 'admin@agrogestion.demo', role: 'ADMIN_PRODUCTOR', farms: ['farm-1', 'farm-2'], eppStatus: 'Entregado', active: true },
    { id: 'user-supervisor', name: 'Carlos Ríos', email: 'agronomo@agrogestion.demo', role: 'TECNICO_AGRONOMO', farms: ['farm-1', 'farm-2'], eppStatus: 'Entregado', active: true },
    { id: 'user-agronomist', name: 'María Torres', email: 'maria@agrogestion.demo', role: 'TECNICO_AGRONOMO', farms: ['farm-1'], eppStatus: 'Entregado', active: true },
    { id: 'user-operator', name: 'José Pérez', email: 'operario@agrogestion.demo', role: 'OPERARIO_CAMPO', farms: ['farm-1'], eppStatus: 'Entregado', active: true }
  ],
  farms: [
    { id: 'farm-1', name: 'El Robledal', municipality: 'San Gil', department: 'Santander', area: 24, owner: 'user-admin', status: 'Activo' },
    { id: 'farm-2', name: 'La Esperanza', municipality: 'Barichara', department: 'Santander', area: 18, owner: 'user-admin', status: 'Activo' }
  ],
  lots: [
    { id: 'lot-1', name: 'Lote Norte', farmId: 'farm-1', area: 8, soilType: 'Franco', responsible: 'user-agronomist', status: 'Activo' },
    { id: 'lot-2', name: 'Lote La Honda', farmId: 'farm-1', area: 6, soilType: 'Franco arcilloso', responsible: 'user-operator', status: 'Activo' },
    { id: 'lot-3', name: 'Lote 3', farmId: 'farm-2', area: 7, soilType: 'Franco arenoso', responsible: 'user-admin', status: 'Activo' }
  ],
  crops: [
    { id: 'crop-1', name: 'Aguacate Hass', variety: 'Hass', category: 'Frutal', sector: 'Frutal', stages: 'Floración, Cuajado, Desarrollo, Cosecha', inputs: ['input-1', 'input-2'] },
    { id: 'crop-2', name: 'Tomate', variety: 'Chonto', category: 'Hortaliza', sector: 'Hortalizas', stages: 'Germinación, Crecimiento, Floración, Cosecha', inputs: ['input-1', 'input-3'] },
    { id: 'crop-3', name: 'Café', variety: 'Castillo', category: 'Permanente', sector: 'Permanente', stages: 'Crecimiento, Floración, Maduración', inputs: ['input-1'] },
    { id: 'crop-4', name: 'Orellana Blanca', variety: 'Pleurotus', category: 'Hongo', sector: 'Hongos', stages: 'Inoculación, Incubación, Fructificación, Cosecha', inputs: ['input-1'] },
    { id: 'crop-5', name: 'Miel Multifloral', variety: 'Apis mellifera', category: 'Apicultura', sector: 'Apicultura', stages: 'Floración, Pecoreo, Operculado, Extracción', inputs: [] }
  ],
  inputs: [
    { id: 'input-1', name: 'Compost orgánico', emoji: '🌱', category: 'Fertilizante', unit: 'kg', stock: 120, icaRegistration: 'ICA-1042', expirationDate: '2027-12-31', preharvestIntervalDays: 0, crops: ['crop-1', 'crop-2', 'crop-3'] },
    { id: 'input-2', name: 'Cal agrícola', emoji: '🪨', category: 'Correctivo', unit: 'kg', stock: 80, icaRegistration: 'ICA-2085', expirationDate: '2028-06-30', preharvestIntervalDays: 0, crops: ['crop-1'] },
    { id: 'input-3', name: 'Mancozeb 80 WP', emoji: '🧪', category: 'Agroquímico', unit: 'kg', stock: 45, icaRegistration: 'ICA-3491', expirationDate: '2027-08-15', preharvestIntervalDays: 15, crops: ['crop-2'] }
  ],
  cycles: [
    { id: 'cycle-1', name: 'Aguacate · Ciclo 2026', farmId: 'farm-1', lotId: 'lot-1', cropId: 'crop-1', sector: 'Frutal', startDate: '2026-11-02', area: 5, target: 12000, status: 'En curso' },
    { id: 'cycle-2', name: 'Tomate · Ciclo 2026', farmId: 'farm-1', lotId: 'lot-2', cropId: 'crop-2', sector: 'Hortalizas', startDate: '2026-11-05', area: 2, target: 8500, status: 'En curso' },
    { id: 'cycle-3', name: 'Orellanas · Ciclo 2026', farmId: 'farm-2', lotId: 'lot-3', cropId: 'crop-4', sector: 'Hongos', startDate: '2026-11-10', area: 1, target: 1800, status: 'En curso' },
    { id: 'cycle-4', name: 'Apiario Norte · Ciclo 2026', farmId: 'farm-2', lotId: 'lot-3', cropId: 'crop-5', sector: 'Apicultura', startDate: '2026-11-12', area: 1, target: 450, status: 'Planeado' }
  ],
  activities: [
    { id: 'activity-1', kind: 'Labor', type: 'Fertilización', cycleId: 'cycle-1', date: '2026-11-14', responsible: 'María Torres', description: 'Aplicación de compost en árboles jóvenes', status: 'Completada', notes: '' },
    { id: 'activity-2', kind: 'Incidencia', type: 'Monitoreo fitosanitario', cycleId: 'cycle-2', priority: 'Media', date: '2026-11-18', responsible: 'José Pérez', description: 'Revisión preventiva de hojas por humedad alta', status: 'En seguimiento', notes: 'Sin afectación crítica' },
    { id: 'activity-3', kind: 'Labor', type: 'Aplicación fitosanitaria', cycleId: 'cycle-2', inputId: 'input-3', dose: 2, quantity: 4, icaRegistration: 'ICA-3491', preharvestIntervalDays: 15, date: '2026-11-20', responsible: 'María Torres', description: 'Control preventivo de tizón temprano con periodo de carencia ICA', status: 'Completada', notes: 'Aplicado con EPP completo' },
    { id: 'activity-4', kind: 'Labor', type: 'Control microclimático', cycleId: 'cycle-3', date: '2026-11-24', responsible: 'María Torres', description: 'Verificación de humedad en sustrato de orellanas', status: 'Pendiente', notes: '' }
  ],
  nurseries: [
    { id: 'nursery-1', name: 'Bandeja Hass octubre', cropId: 'crop-1', cycleId: 'cycle-1', sowingDate: '2026-10-01', quantity: 250, responsible: 'María Torres', germinationDate: '2026-10-12', transplantDate: '', germination: 86, status: 'En seguimiento' }
  ],
  harvests: [
    { id: 'harvest-1', cycleId: 'cycle-1', date: '2026-11-16', quantity: 420, unit: 'kg', quality: 'Primera', responsible: 'María Torres', notes: 'Lote de prueba' }
  ],
  telemetry: [
    { id: 'reading-1', farmId: 'farm-1', lotId: 'lot-1', date: '2026-10-27T08:30', variable: 'Humedad del suelo', value: 64, unit: '%', simulated: true },
    { id: 'reading-2', farmId: 'farm-1', lotId: 'lot-1', date: '2026-10-26T14:00', variable: 'Temperatura', value: 21.4, unit: '°C', simulated: true },
    { id: 'reading-3', farmId: 'farm-1', lotId: 'lot-2', date: '2026-10-27T07:45', variable: 'Humedad del suelo', value: 58, unit: '%', simulated: true }
  ],
  notifications: [
    { id: 'notice-1', title: 'Revisar humedad de suelo', message: 'Lectura simulada de humedad: 58 % en Lote La Honda.', date: '2026-10-27', lotId: 'lot-2', status: 'Pendiente' },
    { id: 'notice-2', title: 'Seguimiento fitosanitario', message: 'Hay una incidencia en seguimiento para el ciclo de tomate.', date: '2026-10-26', lotId: 'lot-2', status: 'Atendida' }
  ]
}

function cleanString(value, fallback = '', { collapseSpaces = true } = {}) {
  if (value === undefined || value === null) return fallback
  const text = String(value).trim()
  if (!text || GARBAGE_STRINGS.has(text.toLowerCase())) return fallback
  return collapseSpaces ? text.replace(/[ \t]{2,}/g, ' ') : text
}

function cleanNumber(value, { fallback = null, min = null, max = null } = {}) {
  if (value === '' || value === null || value === undefined) return fallback
  const num = Number(String(value).replace(',', '.'))
  if (!Number.isFinite(num)) return fallback
  if (min !== null && num < min) return fallback
  if (max !== null && num > max) return fallback
  return num
}

function isValidIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim())
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

function cleanIsoDate(value, fallback = '') {
  const text = cleanString(value, '')
  if (!text) return fallback
  const prefix = text.slice(0, 10)
  return isValidIsoDate(prefix) ? prefix : fallback
}

function cleanDateTime(value, fallback = '') {
  const text = cleanString(value, '')
  if (!text) return fallback
  const parsed = Date.parse(text)
  return Number.isFinite(parsed) ? text : fallback
}

/**
 * Sanea y repara colecciones potencialmente corruptas manteniendo los registros válidos del usuario.
 */
export function sanitizeDataPayload(rawInput) {
  const repairs = []
  const fallbackData = structuredClone(demoData)

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    repairs.push('Estructura raíz inválida restaurada con datos base.')
    return { data: fallbackData, repaired: true, repairs }
  }

  const data = {}
  for (const key of Object.keys(demoData)) {
    if (!Array.isArray(rawInput[key])) {
      data[key] = fallbackData[key]
      repairs.push(`Colección "${key}" reconstruida.`)
    } else {
      data[key] = rawInput[key].filter((item) => item && typeof item === 'object' && !Array.isArray(item))
      if (data[key].length !== rawInput[key].length) {
        repairs.push(`Elementos no válidos removidos de "${key}".`)
      }
    }
  }

  const legacyRoles = { Administrador: 'Admin', Supervisor: 'SuperAdmin', 'Agrónomo': 'Operario' }
  const allowedRoles = ['SuperAdmin', 'Admin', 'Operario', 'ADMIN_PRODUCTOR', 'TECNICO_AGRONOMO', 'OPERARIO_CAMPO']
  data.users = data.users.map((user, idx) => {
    const id = cleanString(user.id, `user-repaired-${idx}`)
    const name = cleanString(user.name, 'Usuario')
    const email = cleanString(user.email, `${id}@agrogestion.demo`).toLowerCase()
    const role = allowedRoles.includes(user.role) ? user.role : legacyRoles[user.role] ?? 'Operario'
    const farms = Array.isArray(user.farms) ? user.farms.map((f) => cleanString(f, '')).filter(Boolean) : []
    return { ...user, id, name, email, role, farms, active: typeof user.active === 'boolean' ? user.active : true }
  })

  const allowedStatuses = ['Activo', 'Inactivo', 'En preparación']
  data.farms = data.farms
    .map((farm, idx) => {
      const id = cleanString(farm.id, `farm-repaired-${idx}`)
      const name = cleanString(farm.name, '')
      if (!name) return null
      const owner = data.users.find((u) => u.id === farm.owner || u.name === farm.owner)?.id ?? farm.owner ?? data.users[0]?.id ?? 'user-admin'
      const area = cleanNumber(farm.area, { fallback: 1, min: 0.01 })
      const status = farm.status === 'En descanso' ? 'En preparación' : allowedStatuses.includes(farm.status) ? farm.status : 'Activo'
      return {
        ...farm,
        id,
        name,
        municipality: cleanString(farm.municipality, 'Sin municipio'),
        department: cleanString(farm.department, 'Sin departamento'),
        area,
        owner,
        status
      }
    })
    .filter(Boolean)

  const farmIds = new Set(data.farms.map((f) => f.id))
  const beforeLots = data.lots.length
  data.lots = data.lots
    .map((lot, idx) => {
      const id = cleanString(lot.id, `lot-repaired-${idx}`)
      const name = cleanString(lot.name, '')
      const farmId = cleanString(lot.farmId, '')
      if (!name || !farmIds.has(farmId)) return null
      const area = cleanNumber(lot.area, { fallback: 1, min: 0.01 })
      const status = lot.status === 'En descanso' ? 'En preparación' : allowedStatuses.includes(lot.status) ? lot.status : 'Activo'
      return {
        ...lot,
        id,
        name,
        farmId,
        area,
        soilType: cleanString(lot.soilType, 'Franco'),
        status
      }
    })
    .filter(Boolean)
  if (data.lots.length !== beforeLots) repairs.push('Lotes sin predio válido depurados.')

  const lotIds = new Set(data.lots.map((l) => l.id))

  data.crops = data.crops
    .map((crop, idx) => {
      const id = cleanString(crop.id, `crop-repaired-${idx}`)
      const name = cleanString(crop.name, '')
      if (!name) return null
      return {
        ...crop,
        id,
        name,
        variety: cleanString(crop.variety, 'Estándar'),
        category: cleanString(crop.category, 'Otro'),
        stages: cleanString(crop.stages, 'Crecimiento, Cosecha'),
        inputs: Array.isArray(crop.inputs) ? crop.inputs.filter((inputId) => typeof inputId === 'string' && inputId.trim()) : []
      }
    })
    .filter(Boolean)
  const cropIds = new Set(data.crops.map((c) => c.id))

  data.inputs = data.inputs
    .map((input, idx) => {
      const id = cleanString(input.id, `input-repaired-${idx}`)
      const name = cleanString(input.name, '')
      if (!name) return null
      const crops = Array.isArray(input.crops)
        ? input.crops.filter((cropId) => cropIds.has(cropId))
        : String(input.crops ?? '')
          .split(',')
          .map((cName) => data.crops.find((c) => c.name === cName.trim())?.id)
          .filter(Boolean)
      const stock = cleanNumber(input.stock, { fallback: 0, min: 0 })
      const preharvestIntervalDays = cleanNumber(input.preharvestIntervalDays, { fallback: 0, min: 0 })
      return {
        ...input,
        id,
        name,
        category: cleanString(input.category, 'Otro'),
        unit: cleanString(input.unit, 'kg'),
        stock,
        preharvestIntervalDays,
        expirationDate: cleanIsoDate(input.expirationDate, ''),
        icaRegistration: cleanString(input.icaRegistration, ''),
        crops
      }
    })
    .filter(Boolean)
  const inputIds = new Set(data.inputs.map((i) => i.id))

  data.crops = data.crops.map((crop) => ({
    ...crop,
    inputs: crop.inputs.filter((inputId) => inputIds.has(inputId))
  }))

  const beforeCycles = data.cycles.length
  data.cycles = data.cycles
    .map((cycle, idx) => {
      const id = cleanString(cycle.id, `cycle-repaired-${idx}`)
      const name = cleanString(cycle.name, '')
      const farmId = cleanString(cycle.farmId, '')
      const lotId = cleanString(cycle.lotId, '')
      const cropId = cleanString(cycle.cropId, '')
      const lot = data.lots.find((item) => item.id === lotId)
      if (!name || !farmIds.has(farmId) || !lot || lot.farmId !== farmId || !cropIds.has(cropId)) return null
      return {
        ...cycle,
        id,
        name,
        farmId,
        lotId,
        cropId,
        startDate: cleanIsoDate(cycle.startDate, new Date().toISOString().slice(0, 10)),
        estimatedEndDate: cleanIsoDate(cycle.estimatedEndDate, ''),
        area: cleanNumber(cycle.area, { fallback: 1, min: 0.01 }),
        target: cleanNumber(cycle.target, { fallback: null, min: 0 }),
        status: cleanString(cycle.status, 'En curso')
      }
    })
    .filter(Boolean)
  if (data.cycles.length !== beforeCycles) repairs.push('Ciclos con referencias rotas depurados.')
  const cycleIds = new Set(data.cycles.map((c) => c.id))

  const beforeActivities = data.activities.length
  data.activities = data.activities
    .map((act, idx) => {
      const id = cleanString(act.id, `activity-repaired-${idx}`)
      const cycleId = cleanString(act.cycleId, '')
      if (!cycleIds.has(cycleId)) return null
      const inputId = act.inputId && inputIds.has(act.inputId) ? act.inputId : ''
      return {
        ...act,
        id,
        kind: ['Labor', 'Incidencia'].includes(act.kind) ? act.kind : 'Labor',
        type: cleanString(act.type, 'Labor agrícola'),
        cycleId,
        date: cleanIsoDate(act.date, new Date().toISOString().slice(0, 10)),
        responsible: cleanString(act.responsible, 'Sin asignar'),
        description: cleanString(act.description, 'Registro agrícola'),
        notes: cleanString(act.notes, ''),
        status: cleanString(act.status, 'Pendiente'),
        ...(inputId ? { inputId } : {}),
        ...(act.preharvestIntervalDays !== undefined && act.preharvestIntervalDays !== ''
          ? { preharvestIntervalDays: cleanNumber(act.preharvestIntervalDays, { fallback: 0, min: 0 }) }
          : {}),
        ...(act.dose !== undefined && act.dose !== ''
          ? { dose: cleanNumber(act.dose, { fallback: null, min: 0.01 }) }
          : {}),
        ...(act.quantity !== undefined && act.quantity !== ''
          ? { quantity: cleanNumber(act.quantity, { fallback: null, min: 0.01 }) }
          : {})
      }
    })
    .filter(Boolean)
  if (data.activities.length !== beforeActivities) repairs.push('Actividades huérfanas depuradas.')

  const beforeHarvests = data.harvests.length
  data.harvests = data.harvests
    .map((harvest, idx) => {
      const id = cleanString(harvest.id, `harvest-repaired-${idx}`)
      const cycleId = cleanString(harvest.cycleId, '')
      const quantity = cleanNumber(harvest.quantity, { fallback: null, min: 0.01 })
      if (!cycleIds.has(cycleId) || quantity === null) return null
      return {
        ...harvest,
        id,
        cycleId,
        date: cleanIsoDate(harvest.date, new Date().toISOString().slice(0, 10)),
        quantity,
        unit: cleanString(harvest.unit, 'kg'),
        quality: cleanString(harvest.quality, 'Sin clasificar'),
        responsible: cleanString(harvest.responsible, 'Sin asignar'),
        notes: cleanString(harvest.notes, '')
      }
    })
    .filter(Boolean)
  if (data.harvests.length !== beforeHarvests) repairs.push('Cosechas corruptas o sin ciclo depuradas.')

  data.nurseries = data.nurseries
    .map((nursery, idx) => {
      const id = cleanString(nursery.id, `nursery-repaired-${idx}`)
      const name = cleanString(nursery.name, '')
      const cropId = cleanString(nursery.cropId, '')
      if (!name || !cropIds.has(cropId)) return null
      const cycleId = nursery.cycleId && cycleIds.has(nursery.cycleId) ? nursery.cycleId : ''
      return {
        ...nursery,
        id,
        name,
        cropId,
        cycleId,
        sowingDate: cleanIsoDate(nursery.sowingDate, new Date().toISOString().slice(0, 10)),
        germinationDate: cleanIsoDate(nursery.germinationDate, ''),
        transplantDate: cleanIsoDate(nursery.transplantDate, ''),
        germination: cleanNumber(nursery.germination, { fallback: 0, min: 0, max: 100 }),
        quantity: cleanNumber(nursery.quantity, { fallback: 1, min: 1 }),
        responsible: cleanString(nursery.responsible, 'Sin asignar'),
        status: cleanString(nursery.status, 'En seguimiento')
      }
    })
    .filter(Boolean)

  data.telemetry = data.telemetry
    .map((reading, idx) => {
      const id = cleanString(reading.id, `reading-repaired-${idx}`)
      const value = cleanNumber(reading.value, { fallback: null })
      const lot = data.lots.find((item) => item.id === reading.lotId)
      if (!farmIds.has(reading.farmId) || !lot || lot.farmId !== reading.farmId || value === null) return null
      return {
        ...reading,
        id,
        variable: cleanString(reading.variable, 'Temperatura'),
        value,
        unit: cleanString(reading.unit, ''),
        date: cleanDateTime(reading.date, new Date().toISOString().slice(0, 16)),
        simulated: true
      }
    })
    .filter(Boolean)

  data.notifications = data.notifications
    .map((notice, idx) => ({
      ...notice,
      id: cleanString(notice.id, `notice-repaired-${idx}`),
      title: cleanString(notice.title, 'Notificación'),
      message: cleanString(notice.message, ''),
      date: cleanIsoDate(notice.date, new Date().toISOString().slice(0, 10)),
      lotId: notice.lotId && lotIds.has(notice.lotId) ? notice.lotId : '',
      status: cleanString(notice.status, 'Pendiente')
    }))

  if (JSON.stringify(rawInput) !== JSON.stringify(data) && repairs.length === 0) {
    repairs.push('Se normalizaron campos inválidos o valores de formato inconsistente.')
  }
  return { data, repaired: repairs.length > 0, repairs }
}

export function consumeSanitizationNotice() {
  const msg = pendingSanitizationNotice
  pendingSanitizationNotice = ''
  return msg
}

/**
 * Lee, valida y sanea las colecciones desde localStorage sin romper la aplicación si el JSON está corrupto.
 */
function readData() {
  let raw = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(demoData)
    const parsed = JSON.parse(raw)
    const { data, repaired, repairs } = sanitizeDataPayload(parsed)
    if (repaired) {
      pendingSanitizationNotice = `Se sanearon datos locales inconsistentes (${repairs.join(' ')}).`
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      } catch {
        // Ignorar errores de cuota al persistir saneamiento
      }
    }
    return data
  } catch (error) {
    console.error('Datos corruptos detectados en localStorage; restaurando respaldo seguro.', error)
    const restored = structuredClone(demoData)
    pendingSanitizationNotice = 'Se detectaron datos locales dañados y se restauró una base limpia de forma segura.'
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(restored))
    } catch {
      // Ignorar errores de almacenamiento
    }
    return restored
  }
}

function writeData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    revision.value += 1
  } catch (error) {
    console.error('No fue posible guardar los datos locales de SENAgro.', error)
    throw new Error('No se pudieron guardar los cambios. Revisa el espacio disponible del navegador.')
  }
}

export function initializeStorage() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    writeData(demoData)
  } else {
    readData()
  }
}

export function getRecords(entity) {
  revision.value
  const data = readData()
  return data[entity] ?? []
}

export function getRecord(entity, id) {
  return getRecords(entity).find((record) => record.id === id) ?? null
}

export function setRecords(entity, records) {
  const data = readData()
  data[entity] = Array.isArray(records) ? records : []
  writeData(data)
  return data[entity]
}

export function batchUpdateStorage(updater) {
  const data = readData()
  updater(data)
  writeData(data)
  return data
}

export const replaceRecords = setRecords

export function saveRecord(entity, record) {
  const data = readData()
  const records = data[entity] ?? []
  const index = records.findIndex((item) => item.id === record.id)
  const cleaned = Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key,
      typeof value === 'string' && key !== 'password'
        ? value.replace(/[ \t]{2,}/g, ' ').trim()
        : value
    ])
  )
  if (typeof cleaned.image === 'string' && cleaned.image.startsWith('data:') &&
      (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(cleaned.image) || cleaned.image.length > 1_500_000)) {
    throw new Error('La imagen no es válida o supera el límite de almacenamiento local (1 MB).')
  }
  const saved = { ...cleaned, id: cleaned.id || `${entity.slice(0, -1)}-${crypto.randomUUID()}` }
  if (index >= 0) records.splice(index, 1, saved)
  else records.unshift(saved)
  data[entity] = records
  writeData(data)
  enqueueOfflineChangeIfNeeded({
    entity,
    action: index >= 0 ? 'update' : 'create',
    recordId: saved.id,
    label: saved.name || saved.title || saved.type || entity
  })
  return saved
}

export function removeRecord(entity, id) {
  const data = readData()
  const blockers = {
    farms: [['lots', 'farmId'], ['cycles', 'farmId'], ['telemetry', 'farmId']],
    lots: [['cycles', 'lotId'], ['telemetry', 'lotId'], ['notifications', 'lotId']],
    crops: [['cycles', 'cropId'], ['nurseries', 'cropId'], ['inputs', 'crops']],
    cycles: [['activities', 'cycleId'], ['nurseries', 'cycleId'], ['harvests', 'cycleId']],
    inputs: [['crops', 'inputs']]
  }
  for (const [relatedEntity, field] of blockers[entity] ?? []) {
    if (data[relatedEntity]?.some((item) => Array.isArray(item[field]) ? item[field].includes(id) : item[field] === id)) {
      throw new Error(`No se puede eliminar: todavía existen registros relacionados en ${relatedEntity}.`)
    }
  }
  if (entity === 'farms') {
    data.users = data.users.map((user) => ({ ...user, farms: (user.farms ?? []).filter((farmId) => farmId !== id) }))
  }
  data[entity] = (data[entity] ?? []).filter((item) => item.id !== id)
  if (entity === 'users') {
    data.farms = data.farms.map((farm) => ({ ...farm, users: (farm.users ?? []).filter((userId) => userId !== id) }))
  }
  writeData(data)
  enqueueOfflineChangeIfNeeded({
    entity,
    action: 'delete',
    recordId: id,
    label: `${entity}:${id}`
  })
}

export function getDemoAccounts() {
  return [
    { username: 'admin', email: 'admin@agrogestion.demo', password: 'Agro2026!', userId: 'user-admin' },
    { username: 'agronomo', email: 'agronomo@agrogestion.demo', password: 'Agro2026!', userId: 'user-supervisor' },
    { username: 'operario', email: 'operario@agrogestion.demo', password: 'Agro2026!', userId: 'user-operator' }
  ]
}
