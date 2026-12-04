<script setup>
/**
 * Vistas separadas de Calendario (mensual/semanal) y Agenda cronológica para el módulo de Ciclos productivos.
 * Completamente independientes entre sí y sincronizadas con los ciclos y filtros activos.
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { visibleFarmIds } from '@/services/permissions'
import { buildCalendarEvents } from '@/features/calendar/calendarEvents'
import EmptyState from '@/components/EmptyState.vue'
import StatusBadge from '@/components/StatusBadge.vue'

const props = defineProps({
  mode: { type: String, required: true }, // 'calendar' | 'agenda'
  cycles: { type: Array, default: () => [] },
  canAddCycle: { type: Boolean, default: false }
})

const emit = defineEmits(['create-cycle', 'clear-filters'])

const router = useRouter()
const auth = useAuthStore()
const SPAN_KEY = 'agrogestion.cycles.calendarSpan.v1'

const now = new Date()
const selectedDate = ref(new Date(now.getFullYear(), now.getMonth(), now.getDate()))
const calendarSpan = ref(localStorage.getItem(SPAN_KEY) === 'week' ? 'week' : 'month')
const monthOptions = Array.from({ length: 12 }, (_, month) => ({
  label: new Intl.DateTimeFormat('es-CO', { month: 'long' }).format(new Date(2024, month, 1)).replace(/^./, (letter) => letter.toLocaleUpperCase('es-CO')),
  value: month
}))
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
watch(calendarSpan, (value) => {
  try {
    localStorage.setItem(SPAN_KEY, value)
  } catch {
    // Ignorar errores de almacenamiento
  }
})

const allowedFarmIds = computed(() => visibleFarmIds(auth.currentUser))
const visibleCycleIds = computed(() => new Set(props.cycles.map((cycle) => cycle.id)))

const events = computed(() => {
  const all = buildCalendarEvents({
    allowedFarmIds: allowedFarmIds.value,
    currentUser: auth.currentUser
  })
  return all.filter((event) => {
    const cycleId = event.kind === 'cycle' ? event.id : event.cycle?.id
    return cycleId && visibleCycleIds.value.has(cycleId)
  })
})
const eventCount = computed(() => new Set(events.value.map((event) =>
  event.kind === 'cycle' ? `cycle:${event.id}` : event.key)).size)

const periodLabel = computed(() => {
  if (calendarSpan.value === 'week') {
    const start = weekStartDate(selectedDate.value)
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
    const fmt = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' })
    return `${fmt.format(start)} – ${fmt.format(end)} ${end.getFullYear()}`
  }
  return new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(selectedDate.value)
})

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
        events: events.value.filter((event) => event.date === key)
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
      events: events.value.filter((event) => event.date === key)
    }
  })
})

const groupedAgenda = computed(() => {
  const groups = new Map()
  for (const event of events.value) {
    if (!groups.has(event.date)) groups.set(event.date, [])
    groups.get(event.date).push(event)
  }
  return [...groups.entries()].map(([date, items]) => ({
    date,
    label: formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    items
  }))
})

function weekStartDate(date) {
  const dayIndex = (date.getDay() + 6) % 7
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - dayIndex)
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

function openCycleDetail(event) {
  const cycleId = event.kind === 'cycle' ? event.id : event.cycle?.id
  if (cycleId) router.push({ name: 'cycle-detail', params: { id: cycleId } })
}
</script>

<template>
  <section v-if="mode === 'calendar'" class="cycle-schedule-panel" aria-label="Vista calendario de ciclos productivos">
    <div class="cycle-schedule-bar">
      <div class="month-navigation">
        <q-btn flat round dense icon="chevron_left" aria-label="Periodo anterior" @click="shiftPeriod(-1)" />
        <q-select v-model="selectedMonth" dense outlined emit-value map-options option-label="label" option-value="value" options-dense :options="monthOptions" aria-label="Seleccionar mes" class="cycle-period-select cycle-month-select" />
        <q-select v-model="selectedYear" dense outlined emit-value map-options option-label="label" option-value="value" options-dense :options="yearOptions" aria-label="Seleccionar año" class="cycle-period-select cycle-year-select" />
        <span v-if="calendarSpan === 'week'" class="cycle-week-range">{{ periodLabel }}</span>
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
        class="span-toggle"
      />
    </div>

    <div class="semaforo-legend-strip">
      <span><i class="legend-dot legend-green"></i>Siembras y labores</span>
      <span><i class="legend-dot legend-yellow"></i>Periodo de carencia ICA</span>
      <span><i class="legend-dot legend-red"></i>Incidencias y cosechas</span>
      <span><i class="calendar-cycle-dot calendar-cycle-dot-0"></i>Ciclo 1</span>
      <span><i class="calendar-cycle-dot calendar-cycle-dot-1"></i>Ciclo 2</span>
      <span><i class="calendar-cycle-dot calendar-cycle-dot-2"></i>Ciclo 3</span>
      <span><i class="calendar-cycle-dot calendar-cycle-dot-3"></i>Ciclo 4</span>
      <span><i class="calendar-cycle-dot calendar-cycle-dot-4"></i>Ciclo 5</span>
      <span class="legend-total">{{ eventCount }} eventos vinculados</span>
    </div>

    <div v-if="events.length === 0" class="cycle-schedule-empty">
      <EmptyState
        emoji="📅"
        message="No hay eventos en el calendario para los ciclos visibles."
        subtext="Crea un ciclo productivo o ajusta los filtros para visualizar fechas programadas."
        :can-create="canAddCycle"
        create-label="Nuevo ciclo productivo"
        @create="emit('create-cycle')"
      />
    </div>

    <template v-else>
      <div class="calendar-grid calendar-weekdays">
        <div v-for="weekday in ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']" :key="weekday">{{ weekday }}</div>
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
            :class="[`semaforo-event-${event.semaforo}`, event.kind === 'cycle' ? `calendar-event-cycle-${event.cycleColorIndex}` : '']"
            @click="openCycleDetail(event)"
          >
            <span class="calendar-event-title"><span v-if="event.kind === 'cycle'" class="cycle-event-index">C{{ event.cycleColorIndex + 1 }}</span><span class="cycle-event-name" :title="event.title">{{ event.title }}</span></span>
            <span class="calendar-event-meta">{{ event.typeLabel }}<template v-if="event.lot?.name"> · {{ event.lot.name }}</template></span>
            <q-tooltip>{{ event.typeLabel }}: {{ event.title }}<template v-if="event.kind === 'cycle'"> · Ciclo {{ event.cycleColorIndex + 1 }}</template></q-tooltip>
          </button>
          <span v-if="calendarSpan === 'month' && day.events.length > 3" class="calendar-more-hint">
            +{{ day.events.length - 3 }} en agenda
          </span>
        </article>
      </div>
    </template>
  </section>

  <section v-else class="cycle-agenda-panel" aria-label="Vista agenda cronológica de ciclos productivos">
    <div class="cycle-agenda-header">
      <div>
        <h2>Agenda cronológica de ciclos y actividades</h2>
        <p>Hitos, labores, periodos de carencia ICA y cosechas ordenados por fecha.</p>
      </div>
      <q-badge color="primary" rounded>{{ eventCount }} eventos</q-badge>
    </div>

    <div v-if="groupedAgenda.length" class="cycle-agenda-groups">
      <div v-for="group in groupedAgenda" :key="group.date" class="cycle-agenda-day-group">
        <div class="cycle-agenda-date-bar">{{ group.label }}</div>
        <button
          v-for="event in group.items"
          :key="event.key"
          type="button"
          class="cycle-agenda-row"
          :class="`semaforo-border-${event.semaforo}`"
          @click="openCycleDetail(event)"
        >
          <span class="cycle-agenda-badge" :class="`semaforo-dot-${event.semaforo}`"></span>
          <div class="cycle-agenda-copy">
            <strong>{{ event.title }}</strong>
            <small>
              {{ event.typeLabel }}
              <template v-if="event.farm?.name"> · {{ event.farm.name }}</template>
              <template v-if="event.lot?.name"> · {{ event.lot.name }}</template>
              <template v-if="event.sector"> · {{ event.sector }}</template>
            </small>
            <small v-if="event.description" class="cycle-agenda-desc">{{ event.description }}</small>
          </div>
          <StatusBadge v-if="event.status" :status="event.status" />
          <q-icon name="chevron_right" class="agenda-chevron" />
        </button>
      </div>
    </div>

    <div v-else class="cycle-schedule-empty">
      <EmptyState
        emoji="🗓️"
        message="No hay actividades o hitos en la agenda cronológica."
        subtext="Registra un ciclo productivo o limpia los filtros para consultar el cronograma."
        :can-create="canAddCycle"
        create-label="Nuevo ciclo productivo"
        @create="emit('create-cycle')"
      />
    </div>
  </section>
</template>

<style scoped>
.cycle-schedule-panel,
.cycle-agenda-panel {
  border-top: 1px solid var(--line);
}

.cycle-schedule-bar,
.cycle-agenda-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  background: #fafcfb;
}

.cycle-agenda-header h2 {
  margin: 0;
  color: var(--green-dark);
  font-size: 16px;
  font-weight: 700;
}

.cycle-agenda-header p {
  margin: 2px 0 0;
  color: var(--green-muted);
  font-size: 13px;
}

.month-navigation {
  display: flex;
  min-width: 0;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.cycle-period-select { flex: 0 0 auto; }
.cycle-month-select { width: 145px; }
.cycle-year-select { width: 92px; }
.cycle-period-select { min-width: 0; }
.cycle-week-range { color: var(--green-muted); font-size: 12px; font-weight: 600; white-space: nowrap; }

.today-button {
  margin-left: 8px;
}

.span-toggle {
  border: 1px solid var(--line);
  border-radius: 8px;
}

.semaforo-legend-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
}

.semaforo-legend-strip > span:not(.legend-total) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.semaforo-legend-strip .calendar-cycle-dot { width: 9px; height: 9px; flex: 0 0 9px; border-radius: 50%; }
.semaforo-legend-strip .calendar-cycle-dot-0 { background: #1b4332; }
.semaforo-legend-strip .calendar-cycle-dot-1 { background: #2457c5; }
.semaforo-legend-strip .calendar-cycle-dot-2 { background: #a8431e; }
.semaforo-legend-strip .calendar-cycle-dot-3 { background: #6941a5; }
.semaforo-legend-strip .calendar-cycle-dot-4 { background: #087f8c; }

.legend-total {
  margin-left: auto;
  font-weight: 600;
  color: var(--green-dark);
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.legend-green { background: #2e7d32; }
.legend-yellow { background: #d97706; }
.legend-red { background: #c62828; }

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.calendar-weekdays {
  min-height: 34px;
  align-items: center;
  border-bottom: 1px solid var(--line);
  background: #f4f7f4;
  color: var(--green-dark);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  text-transform: uppercase;
}

.calendar-days {
  grid-auto-rows: minmax(102px, auto);
}

.calendar-days-week {
  grid-auto-rows: minmax(170px, auto);
}

.calendar-day {
  min-width: 0;
  padding: 6px;
  border-right: 1px solid #edf0ed;
  border-bottom: 1px solid #edf0ed;
  background: #fff;
}

.calendar-day:nth-child(7n) {
  border-right: 0;
}

.calendar-day-outside {
  background: #fbfcfb;
}

.calendar-day-today {
  background: #f4faf4;
}

.calendar-day-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.calendar-day-number {
  display: inline-flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 12px;
  color: #45534a;
}

.calendar-day-outside .calendar-day-number {
  color: #a4aca6;
}

.calendar-today-number {
  background: var(--green-primary);
  color: #fff !important;
  font-weight: 700;
}

.calendar-day-count {
  font-size: 11px;
  color: var(--green-muted);
}

.calendar-event {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
  margin: 3px 0;
  padding: 4px 6px;
  border: 0;
  border-left: 3px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  text-align: left;
}

.calendar-event-title,
.calendar-event-meta {
  overflow: hidden;
  width: 100%;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.calendar-event-title {
  font-size: 11px;
  font-weight: 700;
}

.calendar-event-title:has(.cycle-event-index) { display: flex; align-items: center; gap: 3px; font-size: 12px; }
.cycle-event-index { display: inline-flex; max-width: 100%; flex: 0 0 auto; align-items: center; justify-content: center; overflow: hidden; font-size: 12px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.cycle-event-name { min-width: 0; overflow: hidden; flex: 1 1 auto; text-overflow: ellipsis; white-space: nowrap; }

.calendar-event-meta {
  font-size: 10px;
  opacity: 0.85;
}

.semaforo-event-green {
  border-left-color: #2e7d32;
  background: #eaf5ec;
  color: #1f4f24;
}

.semaforo-event-yellow {
  border-left-color: #d97706;
  background: #fff6e0;
  color: #8a4b00;
}

.semaforo-event-red {
  border-left-color: #c62828;
  background: #fdecec;
  color: #8c1d18;
}

.calendar-event-cycle-0 { border-left-color: #1b4332; background: #e8f1eb; color: #163b2c; }
.calendar-event-cycle-1 { border-left-color: #2457c5; background: #eaf0ff; color: #173f9a; }
.calendar-event-cycle-2 { border-left-color: #a8431e; background: #fff0e9; color: #853115; }
.calendar-event-cycle-3 { border-left-color: #6941a5; background: #f2edfa; color: #503180; }
.calendar-event-cycle-4 { border-left-color: #087f8c; background: #e6f5f5; color: #07636d; }

.calendar-more-hint {
  display: block;
  margin-top: 2px;
  color: var(--green-primary);
  font-size: 10px;
  font-weight: 700;
}

.cycle-agenda-groups {
  padding: 12px 16px;
  display: grid;
  gap: 12px;
}

.cycle-agenda-day-group {
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
}

.cycle-agenda-date-bar {
  padding: 8px 14px;
  background: #f4f7f4;
  border-bottom: 1px solid var(--line);
  color: var(--green-dark);
  font-size: 12px;
  font-weight: 700;
  text-transform: capitalize;
}

.cycle-agenda-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border: 0;
  border-bottom: 1px solid #edf0ed;
  border-left: 4px solid transparent;
  background: #fff;
  cursor: pointer;
  text-align: left;
}

.cycle-agenda-row:last-child {
  border-bottom: 0;
}

.cycle-agenda-row:hover {
  background: #f9fbf9;
}

.semaforo-border-green { border-left-color: #2e7d32; }
.semaforo-border-yellow { border-left-color: #d97706; }
.semaforo-border-red { border-left-color: #c62828; }

.cycle-agenda-badge {
  width: 10px;
  height: 10px;
  flex: 0 0 10px;
  border-radius: 50%;
}

.semaforo-dot-green { background: #2e7d32; }
.semaforo-dot-yellow { background: #d97706; }
.semaforo-dot-red { background: #c62828; }

.cycle-agenda-copy {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.cycle-agenda-copy strong {
  color: var(--green-dark);
  font-size: 14px;
}

.cycle-agenda-copy small {
  color: var(--green-muted);
  font-size: 12px;
}

.cycle-agenda-desc {
  color: var(--text) !important;
}

.agenda-chevron {
  color: #8c9890;
}

.cycle-schedule-empty {
  padding: 16px;
}

@media (max-width: 700px) {
  .calendar-days {
    grid-auto-rows: minmax(76px, auto);
  }
  .calendar-day {
    padding: 4px 2px;
  }
  .calendar-event {
    padding: 3px;
  }
  .calendar-event-title {
    font-size: 9px;
  }
  .calendar-event-title:has(.cycle-event-index) { font-size: 12px; }
  .cycle-event-index { font-size: 12px; }
  .calendar-event-meta {
    display: none;
  }
  .cycle-agenda-groups {
    padding: 10px;
  }
}
</style>
