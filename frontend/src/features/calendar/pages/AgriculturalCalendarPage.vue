<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'
import { canWrite, visibleFarmIds } from '@/services/permissions'
import { getRecord, getRecords } from '@/services/storage'
import { buildCalendarEvents, normalizeSectorLabel } from '@/features/calendar/calendarEvents'
import StatusBadge from '@/components/StatusBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useOptionFilter } from '@/composables/useOptionFilter'

const VIEW_MODE_KEY = 'agrogestion.calendar.viewMode.v1'
const SPAN_MODE_KEY = 'agrogestion.calendar.spanMode.v1'

const router = useRouter()
const $q = useQuasar()
const auth = useAuthStore()
const now = new Date()
const selectedDate = ref(new Date(now.getFullYear(), now.getMonth(), now.getDate()))
const viewMode = ref(localStorage.getItem(VIEW_MODE_KEY) === 'agenda' ? 'agenda' : 'calendar')
const calendarSpan = ref(localStorage.getItem(SPAN_MODE_KEY) === 'week' ? 'week' : 'month')

const filters = ref({
  type: '',
  cropId: '',
  farmId: '',
  sector: '',
  lotId: '',
  status: 'Todos'
})

const selectedEvent = ref(null)
const selectedDay = ref('')
const detailDialog = ref(false)
const dayDialog = ref(false)
const missingData = 'Sin datos registrados'
const allowedFarmIds = computed(() => visibleFarmIds(auth.currentUser))
const isOperator = computed(() => ['Operario', 'OPERARIO_CAMPO'].includes(auth.currentUser?.role))
const canRegisterActivity = computed(() => canWrite(auth.currentUser, 'activities'))

watch(viewMode, (value) => {
  try {
    localStorage.setItem(VIEW_MODE_KEY, value)
  } catch {
    // Ignorar errores de almacenamiento
  }
})

watch(calendarSpan, (value) => {
  try {
    localStorage.setItem(SPAN_MODE_KEY, value)
  } catch {
    // Ignorar errores de almacenamiento
  }
})

const monthOptions = Array.from({ length: 12 }, (_, month) => ({
  label: new Intl.DateTimeFormat('es-CO', { month: 'long' }).format(new Date(2024, month, 1)).replace(/^./, (letter) => letter.toLocaleUpperCase('es-CO')),
  value: month
}))
const weekPeriodLabel = computed(() => {
  const start = weekStartDate(selectedDate.value)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  const format = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' })
  return `${format.format(start)} – ${format.format(end)} ${end.getFullYear()}`
})
const selectedMonth = computed({
  get: () => selectedDate.value.getMonth(),
  set: (month) => {
    selectedDate.value = new Date(selectedDate.value.getFullYear(), Number(month), 1)
    calendarSpan.value = 'month'
  }
})
const yearOptions = computed(() => {
  const currentYear = new Date().getFullYear()
  const selectedYear = selectedDate.value.getFullYear()
  const firstYear = Math.min(1980, selectedYear)
  const lastYear = Math.max(currentYear + 20, selectedYear)
  return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
    const year = firstYear + index
    return { label: String(year), value: year }
  })
})
const selectedYear = computed({
  get: () => selectedDate.value.getFullYear(),
  set: (year) => {
    selectedDate.value = new Date(Number(year), selectedDate.value.getMonth(), 1)
    calendarSpan.value = 'month'
  }
})

const farmOptions = computed(() => {
  const storedFarms = getRecords('farms')
    .filter((farm) => !allowedFarmIds.value || allowedFarmIds.value.includes(farm.id))
  const baseNames = new Set(storedFarms.map((farm) => farm.name))
  const options = [
    { label: 'Todos', value: '' },
    ...storedFarms.map((farm) => ({ label: farm.name, value: farm.id }))
  ]
  for (const fallbackName of ['El Robledal', 'La Esperanza']) {
    if (!baseNames.has(fallbackName)) {
      options.push({ label: fallbackName, value: `name:${fallbackName}` })
    }
  }
  return options
})

const sectorOptions = computed(() => {
  const coreSectors = ['Hortalizas', 'Hongos', 'Apicultura']
  const dynamicSectors = new Set(coreSectors)

  for (const crop of getRecords('crops')) {
    const normalized = normalizeSectorLabel(crop.sector, crop)
    if (normalized && normalized !== 'General') dynamicSectors.add(normalized)
  }
  for (const cycle of getRecords('cycles')) {
    if (cycle.sector) dynamicSectors.add(normalizeSectorLabel(cycle.sector))
  }
  for (const event of allEvents.value) {
    if (event.sector && event.sector !== 'General') dynamicSectors.add(event.sector)
  }

  return [
    { label: 'Todos', value: '' },
    ...[...dynamicSectors].map((sector) => ({ label: sector, value: sector }))
  ]
})

const accessibleCycles = computed(() => getRecords('cycles')
  .filter((cycle) => !allowedFarmIds.value || allowedFarmIds.value.includes(cycle.farmId)))

const lotOptions = computed(() => getRecords('lots')
  .filter((lot) => (!filters.value.farmId || filters.value.farmId.startsWith('name:') || lot.farmId === filters.value.farmId) &&
    (!allowedFarmIds.value || allowedFarmIds.value.includes(lot.farmId)))
  .map((lot) => ({ label: lot.name, value: lot.id })))

const cropOptions = computed(() => {
  const cropIds = new Set(accessibleCycles.value.map((cycle) => cycle.cropId).filter(Boolean))
  return getRecords('crops')
    .filter((crop) => cropIds.has(crop.id))
    .map((crop) => ({ label: crop.name, value: crop.id }))
})

const allEvents = computed(() => buildCalendarEvents({
  allowedFarmIds: allowedFarmIds.value,
  currentUser: auth.currentUser
}))

const eventStatusesByFilter = {
  Programada: ['Planeado', 'Pendiente'],
  'En curso': ['En curso', 'En seguimiento'],
  Completada: ['Finalizado', 'Completada'],
  Cancelada: ['Suspendido', 'Cancelada']
}

const statusOptions = [
  { label: 'Todos', value: 'Todos' },
  { label: 'Programada', value: 'Programada' },
  { label: 'En curso', value: 'En curso' },
  { label: 'Completada', value: 'Completada' },
  { label: 'Cancelada', value: 'Cancelada' }
]

const { filteredOptions: searchableCalendarOptions, filterHandlers: calendarFilterHandlers } = useOptionFilter(() => ({
  farm: farmOptions.value,
  sector: sectorOptions.value,
  type: [
    { label: 'Ciclos productivos', value: 'cycle' },
    { label: 'Labores', value: 'labor' },
    { label: 'Carencia ICA', value: 'carencia' },
    { label: 'Incidencias', value: 'incident' },
    { label: 'Cosechas', value: 'harvest' }
  ],
  crop: cropOptions.value,
  lot: lotOptions.value,
  status: statusOptions
}))

const filteredEvents = computed(() => allEvents.value.filter((event) => {
  if (filters.value.type && event.kind !== filters.value.type) return false
  if (filters.value.cropId && event.crop?.id !== filters.value.cropId) return false
  if (filters.value.farmId) {
    if (filters.value.farmId.startsWith('name:')) {
      const targetName = filters.value.farmId.slice(5).toLocaleLowerCase('es-CO')
      if (String(event.farm?.name ?? '').toLocaleLowerCase('es-CO') !== targetName) return false
    } else if (event.farm?.id !== filters.value.farmId) {
      return false
    }
  }
  if (filters.value.sector && event.sector !== filters.value.sector) return false
  if (filters.value.lotId && event.lot?.id !== filters.value.lotId) return false
  if (filters.value.status !== 'Todos' && !eventStatusesByFilter[filters.value.status]?.includes(event.status)) return false
  return true
}))

// Contadores superiores sincronizados en tiempo real con filteredEvents (cruce Predio + Sector + filtros)
const semaforoCounters = computed(() => ({
  total: new Set(filteredEvents.value.map((event) => event.kind === 'cycle' ? `cycle:${event.id}` : event.key)).size,
  green: new Set(filteredEvents.value.filter((event) => event.semaforo === 'green')
    .map((event) => event.kind === 'cycle' ? `cycle:${event.id}` : event.key)).size,
  yellow: filteredEvents.value.filter((event) => event.semaforo === 'yellow').length,
  red: filteredEvents.value.filter((event) => event.semaforo === 'red').length
}))

const hasActiveFilters = computed(() => Boolean(
  filters.value.type ||
  filters.value.cropId ||
  filters.value.farmId ||
  filters.value.sector ||
  filters.value.lotId ||
  filters.value.status !== 'Todos'
))

const calendarDays = computed(() => {
  if (calendarSpan.value === 'week') {
    const start = weekStartDate(selectedDate.value)
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
      const key = dateKey(date)
      return {
        key,
        date,
        inMonth: true,
        isToday: key === dateKey(now),
        events: filteredEvents.value.filter((event) => event.date === key)
      }
    })
  }

  const year = selectedDate.value.getFullYear()
  const month = selectedDate.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const offset = (firstDay.getDay() + 6) % 7
  const count = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7
  const start = new Date(year, month, 1 - offset)
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    const key = dateKey(date)
    return {
      key,
      date,
      inMonth: date.getMonth() === month,
      isToday: key === dateKey(now),
      events: filteredEvents.value.filter((event) => event.date === key)
    }
  })
})

const groupedAgendaEvents = computed(() => {
  const groups = new Map()
  for (const event of filteredEvents.value) {
    if (!groups.has(event.date)) groups.set(event.date, [])
    groups.get(event.date).push(event)
  }
  return [...groups.entries()].map(([date, items]) => ({
    date,
    label: formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    items
  }))
})

const selectedDayEvents = computed(() => filteredEvents.value.filter((event) => event.date === selectedDay.value))

function weekStartDate(date) {
  const dayIndex = (date.getDay() + 6) % 7
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - dayIndex)
}

function hasValue(value) {
  return value !== undefined && value !== null && value !== ''
}

function dateKey(value) {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  }
  return String(value ?? '').slice(0, 10)
}

function formatDate(value, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  const key = dateKey(value)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return value
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return new Intl.DateTimeFormat('es-CO', options).format(date)
}

function formatArea(value) {
  return `${Number(value).toLocaleString('es-CO', { maximumFractionDigits: 2 })} ha`
}

function relatedNames(entity, ids) {
  if (!Array.isArray(ids)) return ''
  return ids.map((id) => {
    const record = getRecord(entity, id)
    if (record?.name) return record.name
    return entity === 'users'
      ? getRecords('users').find((user) => user.name === id)?.name ?? id
      : ''
  }).filter(Boolean).join(', ')
}

function applicationSummary(application) {
  const details = [getRecord('inputs', application.inputId)?.name ?? missingData]
  if (hasValue(application.batchNumber)) details.push(`Lote: ${application.batchNumber}`)
  if (hasValue(application.quantity)) details.push(`Cantidad: ${application.quantity} ${application.quantityUnit ?? ''}`.trim())
  if (hasValue(application.dose)) details.push(`Dosis: ${application.dose} ${application.doseUnit ?? ''}`.trim())
  if (hasValue(application.method)) details.push(`Método: ${application.method}`)
  if (hasValue(application.expirationDate)) details.push(`Vencimiento: ${formatDate(application.expirationDate)}`)
  if (hasValue(application.preharvestIntervalDays)) details.push(`Carencia: ${application.preharvestIntervalDays} días`)
  if (hasValue(application.reentryIntervalDays)) details.push(`Reentrada: ${application.reentryIntervalDays} días`)
  if (hasValue(application.technicalRecommendation)) details.push(`Recomendación: ${application.technicalRecommendation}`)
  return details.join(' · ')
}

function eventIcon(kind) {
  if (kind === 'cycle') return 'spa'
  if (kind === 'carencia') return 'hourglass_top'
  if (kind === 'incident') return 'warning_amber'
  if (kind === 'harvest') return 'agriculture'
  return 'task_alt'
}

function openEvent(event) {
  selectedEvent.value = event
  dayDialog.value = false
  detailDialog.value = true
}

function openDay(day) {
  selectedDay.value = day.key
  dayDialog.value = true
}

function shiftPeriod(amount) {
  if (calendarSpan.value === 'week') {
    selectedDate.value = new Date(
      selectedDate.value.getFullYear(),
      selectedDate.value.getMonth(),
      selectedDate.value.getDate() + amount * 7
    )
    return
  }
  selectedDate.value = new Date(selectedDate.value.getFullYear(), selectedDate.value.getMonth() + amount, 1)
}

function goToToday() {
  selectedDate.value = new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function clearFilters() {
  filters.value = { type: '', cropId: '', farmId: '', sector: '', lotId: '', status: 'Todos' }
}

function manageEvent() {
  if (!selectedEvent.value) return
  const targetRoute = selectedEvent.value.kind === 'cycle'
    ? 'cycles'
    : selectedEvent.value.kind === 'harvest'
      ? 'harvests'
      : 'activities'
  detailDialog.value = false
  router.push({ name: targetRoute })
}

function registerActivity() {
  if (!canRegisterActivity.value) {
    $q.notify({ type: 'warning', message: 'No tienes permiso para registrar actividades.' })
    return
  }
  router.push({ name: 'activities' })
}
</script>

<template>
  <q-page class="page-content agricultural-calendar-page">
    <section class="calendar-heading">
      <h1>Calendario agrícola</h1>
      <div class="calendar-heading-actions">
        <q-btn-toggle
          v-model="viewMode"
          unelevated
          no-caps
          toggle-color="primary"
          color="white"
          text-color="grey-8"
          :options="[
            { label: 'Calendario', value: 'calendar', icon: 'calendar_month' },
            { label: 'Agenda', value: 'agenda', icon: 'view_agenda' }
          ]"
          class="calendar-view-toggle"
        />
        <q-btn
          v-if="!isOperator"
          color="primary"
          unelevated
          no-caps
          icon="add"
          label="Registrar actividad"
          :disable="!canRegisterActivity"
          @click="registerActivity"
        />
      </div>
    </section>

    <section class="calendar-top-counters" aria-label="Resumen semafórico en tiempo real">
      <div class="counter-chip counter-chip--total">
        <span>Total filtrados</span>
        <strong>{{ semaforoCounters.total }}</strong>
      </div>
      <div class="counter-chip counter-chip--green">
        <span><i class="legend-dot legend-green"></i>Siembras y labores</span>
        <strong>{{ semaforoCounters.green }}</strong>
      </div>
      <div class="counter-chip counter-chip--yellow">
        <span><i class="legend-dot legend-yellow"></i>Carencia ICA activa</span>
        <strong>{{ semaforoCounters.yellow }}</strong>
      </div>
      <div class="counter-chip counter-chip--red">
        <span><i class="legend-dot legend-red"></i>Incidencias y cosechas</span>
        <strong>{{ semaforoCounters.red }}</strong>
      </div>
    </section>

    <q-card flat bordered class="calendar-toolbar-card">
      <div v-if="viewMode === 'calendar'" class="calendar-toolbar">
        <div class="month-navigation">
          <q-btn flat round dense icon="chevron_left" aria-label="Periodo anterior" @click="shiftPeriod(-1)" />
          <q-select v-model="selectedMonth" dense outlined emit-value map-options option-label="label" option-value="value" options-dense :options="monthOptions" aria-label="Seleccionar mes" class="calendar-period-select calendar-month-select" />
          <q-select v-model="selectedYear" dense outlined emit-value map-options option-label="label" option-value="value" options-dense :options="yearOptions" aria-label="Seleccionar año" class="calendar-period-select calendar-year-select" />
          <span v-if="calendarSpan === 'week'" class="calendar-week-range">{{ weekPeriodLabel }}</span>
          <q-btn flat round dense icon="chevron_right" aria-label="Periodo siguiente" @click="shiftPeriod(1)" />
          <q-btn outline dense no-caps color="primary" label="Hoy" class="today-button" @click="goToToday" />
        </div>
        <q-btn-toggle
          v-model="calendarSpan"
          dense
          unelevated
          no-caps
          toggle-color="primary"
          color="white"
          text-color="grey-8"
          :options="[{ label: 'Mensual', value: 'month' }, { label: 'Semanal', value: 'week' }]"
          class="calendar-view-toggle"
        />
      </div>
      <div v-else class="calendar-toolbar">
        <div class="agenda-header-summary">
          <strong>Agenda cronológica independiente</strong>
          <span>Listado ordenado de ciclos, labores, periodos de carencia ICA y cosechas</span>
        </div>
      </div>
      <q-separator />
      <div class="calendar-filters">
        <q-select
          v-model="filters.farmId"
          dense
          outlined
          clearable
          emit-value
          map-options
          use-input
          fill-input
         
          :input-debounce="0"
          behavior="menu"
          label="Predio"
          :options="searchableCalendarOptions.farm ?? farmOptions"
          @filter="calendarFilterHandlers.farm"
          @update:model-value="filters.lotId = ''"
        ><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-select
          v-model="filters.sector"
          dense
          outlined
          clearable
          emit-value
          map-options
          use-input
          fill-input
         
          :input-debounce="0"
          behavior="menu"
          label="Sector"
          :options="searchableCalendarOptions.sector ?? sectorOptions"
          @filter="calendarFilterHandlers.sector"
        ><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-select
          v-model="filters.type"
          dense
          outlined
          clearable
          emit-value
          map-options
          use-input
          fill-input
         
          :input-debounce="0"
          behavior="menu"
          label="Tipo de evento"
          :options="searchableCalendarOptions.type"
          @filter="calendarFilterHandlers.type"
        ><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-select v-model="filters.cropId" dense outlined clearable emit-value map-options option-label="label" option-value="value" use-input fill-input :input-debounce="0" behavior="menu" label="Cultivo" :options="searchableCalendarOptions.crop ?? cropOptions" @filter="calendarFilterHandlers.crop"><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-select v-model="filters.lotId" dense outlined clearable emit-value map-options option-label="label" option-value="value" use-input fill-input :input-debounce="0" behavior="menu" label="Lote" :options="searchableCalendarOptions.lot ?? lotOptions" @filter="calendarFilterHandlers.lot"><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-select v-model="filters.status" dense outlined emit-value map-options option-label="label" option-value="value" use-input fill-input :input-debounce="0" behavior="menu" label="Estado" :options="searchableCalendarOptions.status ?? statusOptions" @filter="calendarFilterHandlers.status"><template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template></q-select>
        <q-btn flat no-caps color="primary" icon="restart_alt" label="Limpiar" @click="clearFilters" />
      </div>
    </q-card>

    <q-card v-if="viewMode === 'calendar'" flat bordered class="calendar-grid-card">
      <q-banner v-if="filteredEvents.length === 0" class="calendar-filter-empty-banner">
        <template #avatar><q-icon name="event_busy" color="primary" /></template>
        <div>
          <strong>{{ hasActiveFilters ? 'Sin eventos para la combinación Predio / Sector / filtros seleccionada.' : 'No hay eventos programados todavía.' }}</strong>
          <div class="text-caption">
            {{ hasActiveFilters ? 'Limpia los filtros para volver a mostrar el calendario completo.' : 'Registra una labor o ciclo productivo para visualizar el calendario semafórico.' }}
          </div>
        </div>
        <template #action>
          <q-btn v-if="hasActiveFilters" flat no-caps color="primary" label="Limpiar filtros" @click="clearFilters" />
          <q-btn v-else-if="canRegisterActivity" unelevated no-caps color="primary" label="Registrar actividad" @click="registerActivity" />
        </template>
      </q-banner>
      <div class="calendar-grid calendar-weekdays">
        <div v-for="weekday in ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']" :key="weekday">{{ weekday }}</div>
      </div>
      <div class="calendar-cycle-legend" aria-label="Colores de ciclos productivos">
        <span><i class="calendar-cycle-dot calendar-cycle-dot-0" />Ciclo 1</span>
        <span><i class="calendar-cycle-dot calendar-cycle-dot-1" />Ciclo 2</span>
        <span><i class="calendar-cycle-dot calendar-cycle-dot-2" />Ciclo 3</span>
        <span><i class="calendar-cycle-dot calendar-cycle-dot-3" />Ciclo 4</span>
        <span><i class="calendar-cycle-dot calendar-cycle-dot-4" />Ciclo 5</span>
        <small>Los colores distinguen ciclos simultáneos</small>
      </div>
      <div class="calendar-grid calendar-days" :class="{ 'calendar-days-week': calendarSpan === 'week' }">
        <article
          v-for="day in calendarDays"
          :key="day.key"
          class="calendar-day"
          :class="{ 'calendar-day-outside': !day.inMonth, 'calendar-day-today': day.isToday }"
        >
          <div class="calendar-day-heading">
            <span class="calendar-day-number" :class="{ 'calendar-today-number': day.isToday }">{{ day.date.getDate() }}</span>
            <span v-if="day.events.length" class="calendar-day-count">{{ day.events.length }}</span>
          </div>
          <button
            v-for="event in day.events.slice(0, calendarSpan === 'week' ? 8 : 3)"
            :key="event.key"
            type="button"
            class="calendar-event"
            :class="[`calendar-event-${event.semaforo}`, event.kind === 'cycle' ? `calendar-event-cycle-${event.cycleColorIndex}` : '']"
            :aria-label="`${event.typeLabel}: ${event.title}, ${formatDate(event.date)}`"
            @click="openEvent(event)"
          >
            <span class="calendar-event-title">{{ event.title }}</span>
            <span class="calendar-event-meta">{{ event.crop?.name || event.typeLabel }}<template v-if="event.lot?.name"> · {{ event.lot.name }}</template></span>
            <q-tooltip>{{ event.typeLabel }}: {{ event.title }}<template v-if="event.kind === 'cycle'"> · Ciclo {{ event.cycleColorIndex + 1 }}</template></q-tooltip>
          </button>
          <button v-if="calendarSpan === 'month' && day.events.length > 3" type="button" class="calendar-more-events" @click="openDay(day)">
            +{{ day.events.length - 3 }} más
          </button>
          <button v-if="!day.events.length && day.inMonth" type="button" class="calendar-empty-hit-area" :aria-label="`Sin eventos el ${formatDate(day.key)}`" disabled />
        </article>
      </div>
    </q-card>

    <q-card v-else flat bordered class="agenda-card">
      <div v-if="groupedAgendaEvents.length" class="agenda-groups">
        <div v-for="group in groupedAgendaEvents" :key="group.date" class="agenda-day-group">
          <div class="agenda-day-header">{{ group.label }}</div>
          <button
            v-for="event in group.items"
            :key="event.key"
            type="button"
            class="agenda-event"
            :class="`agenda-semaforo-${event.semaforo}`"
            @click="openEvent(event)"
          >
            <span class="agenda-date"><strong>{{ formatDate(event.date, { day: '2-digit' }) }}</strong><small>{{ formatDate(event.date, { month: 'short' }) }}</small></span>
            <span class="agenda-event-copy">
              <strong><q-icon class="agenda-event-icon" :name="eventIcon(event.kind)" />{{ event.title }}</strong>
              <small>
                {{ event.typeLabel }}
                <template v-if="event.sector"> · {{ event.sector }}</template>
                <template v-if="event.crop?.name"> · {{ event.crop.name }}</template>
                <template v-if="event.farm?.name"> · {{ event.farm.name }}</template>
                <template v-if="event.lot?.name"> · {{ event.lot.name }}</template>
              </small>
              <small v-if="event.description" class="agenda-event-note">{{ event.description }}</small>
            </span>
            <StatusBadge v-if="event.status" :status="event.status" />
            <q-icon name="chevron_right" class="agenda-chevron" />
          </button>
        </div>
      </div>
      <div v-else class="agenda-empty-wrap">
        <EmptyState
          emoji="📅"
          :message="hasActiveFilters ? 'No hay registros con los filtros seleccionados' : 'No hay actividades programadas en la agenda'"
          :subtext="hasActiveFilters ? 'Prueba cambiando el Predio o Sector seleccionado, o limpia los filtros.' : isOperator ? 'No tienes actividades asignadas para mostrar.' : 'Registra una nueva actividad o ciclo productivo para iniciar tu agenda.'"
          :can-create="hasActiveFilters || canRegisterActivity"
          :create-label="hasActiveFilters ? 'Limpiar filtros' : 'Registrar actividad'"
          @create="hasActiveFilters ? clearFilters() : registerActivity()"
        />
      </div>
    </q-card>

    <q-dialog v-model="dayDialog">
      <q-card class="calendar-day-dialog">
        <q-card-section class="calendar-dialog-heading">
          <div><small>AGENDA DEL DÍA</small><h2>{{ formatDate(selectedDay) }}</h2></div>
          <q-btn flat round dense icon="close" v-close-popup aria-label="Cerrar" />
        </q-card-section>
        <q-separator />
        <q-card-section class="calendar-day-content">
          <q-list v-if="selectedDayEvents.length" separator>
            <q-item v-for="event in selectedDayEvents" :key="event.key" clickable @click="openEvent(event)">
              <q-item-section>
                <q-item-label><q-icon class="decorative-inline-icon" :name="eventIcon(event.kind)" />{{ event.title }}</q-item-label>
                <q-item-label caption>{{ event.typeLabel }} · {{ event.crop?.name || missingData }} · {{ event.lot?.name || missingData }}</q-item-label>
              </q-item-section>
              <q-item-section side><StatusBadge v-if="event.status" :status="event.status" /></q-item-section>
            </q-item>
          </q-list>
          <div v-else class="calendar-empty-state"><strong>No hay registros para este día.</strong></div>
        </q-card-section>
        <q-separator />
        <q-card-actions align="right" class="calendar-detail-actions"><q-btn flat no-caps label="Cerrar" v-close-popup /></q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="detailDialog">
      <q-card v-if="selectedEvent" class="calendar-detail-dialog">
        <q-card-section class="calendar-detail-banner" :class="`calendar-detail-${selectedEvent.semaforo}`">
          <div class="calendar-detail-title">
            <div><small>{{ selectedEvent.typeLabel }}</small><h2><q-icon class="decorative-inline-icon" :name="eventIcon(selectedEvent.kind)" />{{ selectedEvent.title }}</h2></div>
          </div>
          <q-btn flat round dense icon="close" v-close-popup aria-label="Cerrar detalle" />
        </q-card-section>
        <q-card-section class="calendar-detail-content">
          <div class="calendar-detail-location">
            <span v-if="selectedEvent.farm?.name"><q-icon name="landscape" />{{ selectedEvent.farm.name }}</span>
            <span v-if="selectedEvent.lot?.name"><q-icon name="grid_view" />{{ selectedEvent.lot.name }}</span>
            <span v-if="selectedEvent.crop?.name"><q-icon name="eco" />{{ selectedEvent.crop.name }}</span>
            <span v-if="selectedEvent.sector"><q-icon name="category" />{{ selectedEvent.sector }}</span>
          </div>
          <div class="calendar-detail-fields">
            <template v-if="selectedEvent.kind === 'cycle'">
              <div v-if="hasValue(selectedEvent.record.name)"><small>Nombre del ciclo</small><strong>{{ selectedEvent.record.name }}</strong></div>
              <div v-if="selectedEvent.crop?.name"><small>Cultivo</small><strong>{{ selectedEvent.crop.name }}</strong></div>
              <div v-if="selectedEvent.farm?.name"><small>Predio</small><strong>{{ selectedEvent.farm.name }}</strong></div>
              <div v-if="selectedEvent.lot?.name"><small>Lote</small><strong>{{ selectedEvent.lot.name }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.startDate)"><small>Fecha de inicio</small><strong>{{ formatDate(selectedEvent.record.startDate) }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.area)"><small>Área cultivada</small><strong>{{ formatArea(selectedEvent.record.area) }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.target)"><small>Meta de producción</small><strong>{{ Number(selectedEvent.record.target).toLocaleString('es-CO') }} kg</strong></div>
              <div v-if="hasValue(selectedEvent.record.status)"><small>Estado</small><StatusBadge :status="selectedEvent.record.status" /></div>
              <div v-if="hasValue(selectedEvent.record.notes)" class="calendar-detail-wide"><small>Observaciones</small><p>{{ selectedEvent.record.notes }}</p></div>
            </template>
            <template v-else-if="selectedEvent.kind === 'carencia'">
              <div class="calendar-detail-wide"><small>Cálculo oficial RF-26</small><p>{{ selectedEvent.description }}</p></div>
              <div><small>Fecha de aplicación</small><strong>{{ formatDate(selectedEvent.applicationDate) }}</strong></div>
              <div><small>Cosecha habilitada desde</small><strong>{{ formatDate(selectedEvent.releaseDate) }}</strong></div>
              <div><small>Días de carencia</small><strong>{{ selectedEvent.carenciaDays }} días</strong></div>
              <div v-if="selectedEvent.cycle?.name"><small>Ciclo productivo</small><strong>{{ selectedEvent.cycle.name }}</strong></div>
            </template>
            <template v-else>
              <div v-if="hasValue(selectedEvent.record.kind)"><small>Tipo de registro</small><strong>{{ selectedEvent.record.kind }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.type)"><small>Actividad</small><strong>{{ selectedEvent.record.type }}</strong></div>
              <div v-if="selectedEvent.cycle?.name"><small>Ciclo productivo</small><strong>{{ selectedEvent.cycle.name }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.date)"><small>Fecha</small><strong>{{ formatDate(selectedEvent.record.date) }}</strong></div>
              <div v-if="hasValue(selectedEvent.responsible)"><small>Responsable</small><strong>{{ selectedEvent.responsible }}</strong></div>
              <div v-if="hasValue(selectedEvent.record.status)"><small>Estado</small><StatusBadge :status="selectedEvent.record.status" /></div>
              <div v-if="relatedNames('inputs', selectedEvent.record.inputIds)" class="calendar-detail-wide"><small>Insumos utilizados</small><p>{{ relatedNames('inputs', selectedEvent.record.inputIds) }}</p></div>
              <div v-if="hasValue(selectedEvent.record.description)" class="calendar-detail-wide"><small>Descripción</small><p>{{ selectedEvent.record.description }}</p></div>
              <div v-if="selectedEvent.record.applications?.length" class="calendar-detail-wide"><small>Productos aplicados</small><p v-for="(application, index) in selectedEvent.record.applications" :key="index">{{ applicationSummary(application) }}</p></div>
              <div v-if="hasValue(selectedEvent.record.notes)" class="calendar-detail-wide"><small>Observaciones</small><p>{{ selectedEvent.record.notes }}</p></div>
            </template>
          </div>
        </q-card-section>
        <q-separator />
        <q-card-actions align="right" class="calendar-detail-actions">
          <q-btn flat no-caps label="Cerrar" v-close-popup />
          <q-btn v-if="!isOperator" unelevated color="primary" no-caps icon="open_in_new" label="Gestionar registro" @click="manageEvent" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<style scoped>
.agricultural-calendar-page { max-width: 1600px; margin: 0 auto; padding: 16px 20px 24px; }
.calendar-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.calendar-heading h1 { margin: 0; color: var(--green-dark); font-size: 24px; font-weight: 700; line-height: 1.2; }
.calendar-heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.calendar-top-counters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
.counter-chip { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: #fff; box-shadow: 0 2px 6px rgb(18 61 41 / 4%); }
.counter-chip span { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: 12px; font-weight: 600; }
.counter-chip strong { color: var(--green-dark); font-size: 18px; font-weight: 800; }
.counter-chip--green { border-left: 4px solid #2e7d32; }
.counter-chip--yellow { border-left: 4px solid #d97706; }
.counter-chip--red { border-left: 4px solid #c62828; }
.calendar-toolbar-card, .calendar-grid-card, .agenda-card { overflow: hidden; border-color: var(--line); border-radius: 12px; box-shadow: var(--shadow); margin-bottom: 12px; }
.calendar-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 10px 14px; }
.agenda-header-summary { display: flex; flex-direction: column; gap: 2px; }
.agenda-header-summary strong { color: var(--green-dark); font-size: 15px; }
.agenda-header-summary span { color: var(--green-muted); font-size: 12px; }
.month-navigation { display: flex; min-width: 0; align-items: center; gap: 6px; }
.calendar-period-select { flex: 0 0 auto; }
.calendar-month-select { width: 145px; }
.calendar-year-select { width: 92px; }
.calendar-week-range { color: var(--green-muted); font-size: 12px; font-weight: 600; white-space: nowrap; }
.today-button { margin-left: 8px; }
.calendar-view-toggle { border: 1px solid var(--line); border-radius: 8px; }
.calendar-filters { display: grid; grid-template-columns: repeat(6, minmax(120px, 1fr)) auto; align-items: center; gap: 10px; padding: 10px 14px; }
.legend-dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.legend-green { background: #2e7d32; }
.legend-yellow { background: #d97706; }
.legend-red { background: #c62828; }
.calendar-filter-empty-banner { border-bottom: 1px solid var(--line); background: #f8faf8; color: var(--green-dark); }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
.calendar-weekdays { min-height: 34px; align-items: center; border-bottom: 1px solid var(--line); background: #f4f7f4; color: var(--green-dark); font-size: 11px; font-weight: 700; text-align: center; text-transform: uppercase; }
.calendar-cycle-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 7px 12px 0; color: #47564d; font-size: 10px; }
.calendar-cycle-legend span { display: inline-flex; align-items: center; gap: 4px; }
.calendar-cycle-legend small { color: var(--green-muted); }
.calendar-cycle-dot { width: 9px; height: 9px; border-radius: 50%; }
.calendar-cycle-dot-0 { background: #1b4332; }
.calendar-cycle-dot-1 { background: #2457c5; }
.calendar-cycle-dot-2 { background: #a8431e; }
.calendar-cycle-dot-3 { background: #6941a5; }
.calendar-cycle-dot-4 { background: #087f8c; }
.calendar-days { grid-auto-rows: minmax(106px, auto); }
.calendar-days-week { grid-auto-rows: minmax(180px, auto); }
.calendar-day { position: relative; min-width: 0; padding: 7px 6px; border-right: 1px solid #edf0ed; border-bottom: 1px solid #edf0ed; background: #fff; }
.calendar-day:nth-child(7n) { border-right: 0; }
.calendar-day-outside { background: #fbfcfb; }
.calendar-day-today { background: #f4faf4; }
.calendar-day-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.calendar-day-number { display: inline-flex; width: 24px; height: 24px; align-items: center; justify-content: center; border-radius: 50%; color: #45534a; font-size: 12px; }
.calendar-day-outside .calendar-day-number { color: #a4aca6; }
.calendar-today-number { background: var(--green-primary); color: #fff !important; font-weight: 700; }
.calendar-day-count { color: #738078; font-size: 11px; }
.calendar-event { display: flex; width: 100%; min-width: 0; flex-direction: column; gap: 1px; margin: 3px 0; padding: 4px 6px; overflow: hidden; border: 0; border-left: 3px solid transparent; border-radius: 4px; cursor: pointer; text-align: left; }
.calendar-event:hover { filter: brightness(.97); }
.calendar-event-title { overflow: hidden; width: 100%; font-size: 11px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.calendar-event-meta { overflow: hidden; width: 100%; font-size: 10px; opacity: .85; text-overflow: ellipsis; white-space: nowrap; }
.calendar-event-green { border-left-color: #2e7d32; background: #eaf5ec; color: #1f4f24; }
.calendar-event-yellow { border-left-color: #d97706; background: #fff6e0; color: #8a4b00; }
.calendar-event-red { border-left-color: #c62828; background: #fdecec; color: #8c1d18; }
.calendar-event-cycle-0 { border-left-color: #1b4332; background: #e8f1eb; color: #163b2c; }
.calendar-event-cycle-1 { border-left-color: #2457c5; background: #eaf0ff; color: #173f9a; }
.calendar-event-cycle-2 { border-left-color: #a8431e; background: #fff0e9; color: #853115; }
.calendar-event-cycle-3 { border-left-color: #6941a5; background: #f2edfa; color: #503180; }
.calendar-event-cycle-4 { border-left-color: #087f8c; background: #e6f5f5; color: #07636d; }
.calendar-more-events { margin: 2px 3px; padding: 2px 3px; border: 0; background: transparent; color: var(--green-primary); cursor: pointer; font-size: 11px; font-weight: 700; }
.calendar-empty-hit-area { display: block; width: 100%; height: 28px; border: 0; background: transparent; }
.agenda-groups { display: grid; gap: 10px; padding: 12px 14px; }
.agenda-day-group { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: #fff; }
.agenda-day-header { padding: 8px 14px; background: #f4f7f4; border-bottom: 1px solid var(--line); color: var(--green-dark); font-size: 12px; font-weight: 700; text-transform: capitalize; }
.agenda-event { display: flex; width: 100%; align-items: center; gap: 14px; padding: 11px 14px; border: 0; border-bottom: 1px solid #edf0ed; border-left: 4px solid transparent; background: #fff; cursor: pointer; text-align: left; }
.agenda-event:last-child { border-bottom: 0; }
.agenda-event:hover { background: #fafcfb; }
.agenda-semaforo-green { border-left-color: #2e7d32; }
.agenda-semaforo-yellow { border-left-color: #d97706; }
.agenda-semaforo-red { border-left-color: #c62828; }
.agenda-date { display: flex; width: 40px; flex: 0 0 40px; flex-direction: column; align-items: center; color: #435149; line-height: 1.15; }
.agenda-date strong { font-size: 17px; }
.agenda-date small { margin-top: 2px; color: #77837b; font-size: 10px; text-transform: uppercase; }
.agenda-event-icon { flex: 0 0 auto; color: var(--green-muted); font-size: 17px; }
.agenda-event-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.agenda-event-copy strong { display: flex; align-items: center; gap: 7px; overflow: hidden; color: #26342b; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.agenda-event-copy small { overflow: hidden; color: #6a776e; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.agenda-event-note { color: var(--text) !important; }
.agenda-chevron { color: #8c9890; }
.agenda-empty-wrap { padding: 16px; }
.calendar-empty-state { display: flex; min-height: 100px; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 12px; color: #67746b; text-align: center; }
.calendar-day-dialog, .calendar-detail-dialog { border-radius: 14px; }
.calendar-dialog-heading, .calendar-detail-banner { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex: 0 0 auto; }
.calendar-dialog-heading small, .calendar-detail-title small { color: #6a786e; font-size: 11px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; }
.calendar-dialog-heading h2 { margin: 4px 0 0; color: var(--green-dark); font-size: 19px; text-transform: capitalize; }
.calendar-day-content > .q-list { min-width: 0; max-width: 100%; }
.calendar-detail-banner { align-items: center; }
.calendar-detail-green { background: #eaf5ec; color: #1f4f24; }
.calendar-detail-yellow { background: #fff6e0; color: #8a4b00; }
.calendar-detail-red { background: #fdecec; color: #8c1d18; }
.calendar-detail-title { display: flex; min-width: 0; align-items: center; gap: 12px; }
.calendar-detail-title h2 { display: flex; align-items: center; gap: 8px; margin: 3px 0 0; overflow-wrap: anywhere; font-size: 19px; line-height: 1.2; }
.calendar-detail-location { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-bottom: 9px; color: #4a5b50; font-size: 12px; }
.calendar-detail-location span { display: inline-flex; align-items: center; gap: 5px; }
.calendar-detail-location .q-icon { color: var(--green-muted); font-size: 16px; }
.calendar-detail-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.calendar-detail-fields > div { display: flex; min-width: 0; flex-direction: column; align-items: flex-start; gap: 3px; }
.calendar-detail-fields small { color: #768178; font-size: 11px; }
.calendar-detail-fields strong { overflow-wrap: anywhere; color: #26342b; font-size: 13px; }
.calendar-detail-wide { grid-column: 1 / -1; }
.calendar-detail-wide p { margin: 0; color: #34433a; font-size: 13px; line-height: 1.5; white-space: pre-wrap; }
.calendar-detail-actions { background: #fff; }

@media (max-width: 1100px) {
  .calendar-filters { grid-template-columns: repeat(3, minmax(120px, 1fr)); }
}
@media (max-width: 900px) {
  .agricultural-calendar-page { padding: 14px 14px 20px; }
  .calendar-top-counters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .calendar-days { grid-auto-rows: minmax(92px, auto); }
}
@media (max-width: 600px) {
  .agricultural-calendar-page { padding: 12px 10px 18px; }
  .calendar-heading { align-items: flex-start; flex-direction: column; }
  .calendar-heading h1 { font-size: 21px; }
  .calendar-toolbar { align-items: flex-start; flex-direction: column; padding: 10px; }
  .month-navigation { width: 100%; justify-content: center; }
  .month-navigation { flex-wrap: wrap; justify-content: center; }
  .calendar-month-select { width: 132px; }
  .calendar-year-select { width: 82px; }
  .calendar-view-toggle { align-self: stretch; }
  .calendar-view-toggle :deep(.q-btn) { flex: 1; }
  .calendar-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 10px; }
  .calendar-filters :deep(.q-field) { min-width: 0; }
  .calendar-days { grid-auto-rows: minmax(76px, auto); }
  .calendar-day { padding: 4px 2px; }
  .calendar-day-number { width: 20px; height: 20px; font-size: 10px; }
  .calendar-event { padding: 3px; border-left-width: 2px; }
  .calendar-event-title { font-size: 9px; }
  .calendar-event-meta { display: none; }
  .agenda-groups { padding: 8px; }
  .agenda-event { gap: 8px; padding: 10px; }
  .calendar-detail-fields { gap: 10px; }
}
</style>
