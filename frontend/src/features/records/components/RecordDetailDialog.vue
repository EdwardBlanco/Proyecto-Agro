<script setup>
import { computed } from 'vue'
import { entityConfig } from '@/features/records/config'
import { getRecord, getRecords } from '@/services/storage'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  entity: { type: String, required: true },
  record: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue'])
const missingData = 'Sin datos registrados'

const configuredFields = computed(() => entityConfig[props.entity]?.fields ?? [])
const lotFarm = computed(() => props.entity === 'lots' && props.record?.farmId
  ? getRecord('farms', props.record.farmId)
  : null)
const relatedDetails = computed(() => {
  const record = props.record
  if (!record) return []

  if (props.entity === 'farms') {
    const lots = getRecords('lots').filter((lot) => lot.farmId === record.id)
    const lotIds = new Set(lots.map((lot) => lot.id))
    const cycles = getRecords('cycles').filter((cycle) => cycle.farmId === record.id || lotIds.has(cycle.lotId))
    return [
      { key: 'related-lots', label: 'Lotes asociados', value: namesOf(lots) },
      { key: 'related-cycles', label: 'Ciclos productivos asociados', value: namesOf(cycles) }
    ]
  }

  if (props.entity === 'lots') {
    const cycles = getRecords('cycles').filter((cycle) => cycle.lotId === record.id)
    const cropIds = [...new Set(cycles.map((cycle) => cycle.cropId).filter(Boolean))]
    const crops = cropIds.map((id) => getRecord('crops', id)).filter(Boolean)
    return [
      { key: 'related-crops', label: 'Cultivos asociados', value: namesOf(crops) },
      { key: 'related-cycles', label: 'Ciclos productivos asociados', value: namesOf(cycles) }
    ]
  }

  if (props.entity === 'crops') {
    const cycles = getRecords('cycles').filter((cycle) => cycle.cropId === record.id)
    const cycleIds = new Set(cycles.map((cycle) => cycle.id))
    const nurseries = getRecords('nurseries').filter((nursery) =>
      nursery.cropId === record.id || cycleIds.has(nursery.cycleId))
    return [
      { key: 'related-cycles', label: 'Ciclos productivos asociados', value: namesOf(cycles) },
      { key: 'related-nurseries', label: 'Semilleros asociados', value: namesOf(nurseries) }
    ]
  }

  return []
})

const details = computed(() => {
  if (!props.record) return []
  const knownFields = new Set(configuredFields.value.map((field) => field.key))
  const configured = configuredFields.value
    .filter((field) => !(props.entity === 'lots' && ['image', 'name', 'farmId', 'status'].includes(field.key)))
    .map((field) => ({
    key: field.key,
    label: field.label,
    type: field.type,
    value: formatValue(props.record[field.key], field)
    }))
  const additional = Object.entries(props.record)
    .filter(([key]) => !knownFields.has(key))
    .map(([key, value]) => ({
      key,
      label: key === 'id' ? 'Identificador' : key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()),
      value: formatValue(value)
    }))
  return [...configured, ...additional, ...relatedDetails.value]
})

function formatValue(value, field) {
  if (value === undefined || value === null || value === '') return missingData
  if (field?.type === 'image') return 'Imagen guardada localmente'
  if (field?.entity || field?.type === 'users') {
    const relation = field.entity ?? 'users'
    const ids = Array.isArray(value) ? value : [value]
    return ids.map((id) => {
      const relatedRecord = getRecord(relation, id)
      if (relatedRecord?.name ?? relatedRecord?.title) return relatedRecord.name ?? relatedRecord.title
      if (relation === 'users') {
        const matchedUser = getRecords('users').find((user) =>
          [user.name, user.username, user.email].some((identity) => String(identity ?? '') === String(id)))
        if (matchedUser?.name) return matchedUser.name
      }
      return String(id)
    }).join(', ') || missingData
  }
  if (Array.isArray(value)) {
    return value.map((item) => typeof item === 'object' && item !== null
      ? JSON.stringify(item)
      : String(item)).join(', ') || missingData
  }
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return String(value)
}

function namesOf(records) {
  return records.map((record) => record.name ?? record.title ?? record.id).join(', ') || 'Sin vínculos registrados'
}
</script>

<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)">
    <q-card class="record-dialog detail-dialog reusable-detail-dialog">
      <q-card-section class="dialog-heading">
        <div>
          <h2>Detalle de {{ entityConfig[entity]?.singular ?? 'registro' }}</h2>
          <p>{{ record?.name ?? record?.title ?? 'Información registrada' }}</p>
        </div>
        <q-btn flat round icon="close" aria-label="Cerrar detalle" @click="emit('update:modelValue', false)" />
      </q-card-section>
      <q-separator />
      <q-card-section v-if="record" class="dialog-body record-detail-body">
        <div v-if="entity === 'lots'" class="record-detail-hero">
          <img v-if="record.image" :src="record.image" :alt="`Imagen de ${record.name || 'lote'}`" />
          <div v-else class="record-detail-image-placeholder"><q-icon name="landscape" aria-hidden="true" /></div>
          <div class="record-detail-hero-copy">
            <h3>{{ record.name || missingData }}</h3>
            <span><q-icon name="home_work" />{{ lotFarm?.name || missingData }}</span>
            <q-badge :color="record.status === 'Activo' ? 'positive' : record.status === 'Inactivo' ? 'grey-7' : 'warning'" :label="record.status || 'Sin estado'" />
          </div>
        </div>
        <div class="record-detail-list">
          <div v-for="detail in details" :key="detail.key" class="record-detail-field">
            <span>{{ detail.label }}</span>
            <img v-if="detail.type === 'image' && record[detail.key]" class="record-detail-image" :src="record[detail.key]" alt="Imagen del registro" />
            <strong>{{ detail.value }}</strong>
          </div>
        </div>
      </q-card-section>
      <q-separator />
      <q-card-actions class="dialog-footer">
        <q-btn unelevated color="primary" no-caps label="Cerrar" @click="emit('update:modelValue', false)" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.record-detail-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 8px;
}

.record-detail-field {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #f8faf8;
}

.record-detail-field span {
  color: var(--green-muted);
  font-size: 12px;
  font-weight: 600;
}

.record-detail-field strong {
  color: var(--green-dark);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.45;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.record-detail-image {
  display: block;
  width: 100%;
  max-width: 100%;
  max-height: 240px;
  object-fit: contain;
  border-radius: 8px;
}

.record-detail-hero {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 14px;
  margin-bottom: 10px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #f8faf8;
}

.record-detail-hero > img,
.record-detail-image-placeholder {
  display: flex;
  width: 112px;
  height: 76px;
  flex: 0 0 112px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 8px;
  background: var(--green-soft);
  object-fit: cover;
}

.record-detail-image-placeholder .q-icon { color: var(--green-muted); font-size: 30px; }
.record-detail-hero-copy { display: flex; min-width: 0; flex-direction: column; align-items: flex-start; gap: 5px; }
.record-detail-hero-copy h3 { margin: 0; color: var(--green-dark); font-size: 17px; overflow-wrap: anywhere; }
.record-detail-hero-copy > span { display: inline-flex; align-items: center; gap: 5px; color: var(--green-muted); font-size: 12px; }
.record-detail-hero-copy .q-icon { font-size: 16px; }

@media (max-width: 520px) {
  .record-detail-list { grid-template-columns: minmax(0, 1fr); }
  .record-detail-hero { gap: 10px; }
  .record-detail-hero > img,
  .record-detail-image-placeholder { width: 86px; height: 68px; flex-basis: 86px; }
}
</style>
