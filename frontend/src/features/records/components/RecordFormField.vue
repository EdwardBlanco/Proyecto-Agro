<script setup>
/**
 * Campo dinámico de formulario reutilizado por RecordsPage.vue según la definición de config.js.
 * Renderiza selectores relacionales/enumerados o inputs con saneamiento, rechazo de dobles espacios y botones +/- numéricos.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { hasConsecutiveSpaces } from '@/features/records/validation'

const props = defineProps({
  field: { type: Object, required: true },
  options: { type: Array, default: () => [] },
  extraRules: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
})

const model = defineModel()
const passwordVisible = ref(false)
const imageInput = ref(null)
const imageError = ref('')
const filteredOptions = ref([...props.options])
const selectedOptionLabel = computed(() => {
  const selected = Array.isArray(model.value) ? model.value : [model.value]
  return selected
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map((value) => props.options.find((option) => String(option?.value) === String(value))?.label)
    .filter(Boolean)
    .join(', ')
})
const MAX_IMAGE_BYTES = 1024 * 1024
const emojiOptions = ['🍎', '🍊', '🍋', '🍇', '🍓', '🍅', '🥕', '🥬', '🥦', '🌽', '🌾', '🌱', '🌿', '🍃', '🪴', '🧪', '💧', '🪣', '🛠️', '🚜']

const numberStep = computed(() => {
  const configuredStep = Number(props.field.step)
  if (Number.isFinite(configuredStep) && configuredStep > 0) return configuredStep
  if (props.field.integer) return 1
  return props.field.key === 'area' ? 0.1 : 1
})

const placeholder = computed(() => props.field.placeholder ??
  (props.field.type === 'email' ? 'nombre@dominio.com' :
    ['ref', 'users', 'farms', 'select', 'select-value'].includes(props.field.type)
      ? `Selecciona ${props.field.label.toLocaleLowerCase()}`
      : props.field.type === 'textarea'
        ? `Describe ${props.field.label.toLocaleLowerCase()}`
        : props.field.type === 'date' || props.field.type === 'datetime-local'
          ? 'Selecciona fecha'
          : `Ingresa ${props.field.label.toLocaleLowerCase()}`))

const inputType = computed(() => props.field.type === 'password'
  ? passwordVisible.value ? 'text' : 'password'
  : props.field.type === 'textarea' ? 'textarea'
    : props.field.type === 'date' ? 'date'
      : props.field.type === 'datetime-local' ? 'datetime-local' : 'text')

const inputRules = computed(() => [
  ...props.extraRules,
  ...(props.field.required ? [value => {
    if (value === '' || value === null || value === undefined) return 'Este campo es obligatorio'
    if (typeof value === 'string' && props.field.type !== 'password' && !value.trim()) return 'Este campo es obligatorio'
    return true
  }] : []),
  ...(props.field.type !== 'password' && props.field.type !== 'number' && props.field.type !== 'date' && props.field.type !== 'datetime-local'
    ? [value => !value || !hasConsecutiveSpaces(value) || 'No se permiten dobles espacios consecutivos']
    : []),
  ...(props.field.maxLength ? [value => !value || String(value).length <= props.field.maxLength || `Usa máximo ${props.field.maxLength} caracteres`] : []),
  ...(props.field.textOnly ? [value => !value || /^[\p{L}\p{M}\s.'-]+$/u.test(value) || 'Ingresa solo texto, sin números ni símbolos'] : []),
  ...(props.field.type === 'email' ? [value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim()) || 'Ingresa un correo electrónico válido'] : []),
  ...(props.field.type === 'password' ? [value => !value || String(value).length >= 6 || 'La contraseña debe tener al menos 6 caracteres'] : []),
  ...(props.field.type === 'number' ? [
    value => value === '' || value === null || Number.isFinite(Number(String(value).replace(',', '.'))) || 'Ingresa un número válido',
    ...(props.field.integer ? [value => value === '' || value === null || Number.isInteger(Number(String(value).replace(',', '.'))) || 'Ingresa un número entero'] : []),
    ...(props.field.maxLength ? [value => value === '' || value === null || String(value).length <= props.field.maxLength || `Usa máximo ${props.field.maxLength} caracteres`] : []),
    ...(props.field.min !== undefined ? [value => value === '' || value === null || Number(String(value).replace(',', '.')) >= props.field.min || `El valor mínimo es ${props.field.min}`] : []),
    ...(props.field.max !== undefined ? [value => value === '' || value === null || Number(String(value).replace(',', '.')) <= props.field.max || `El valor máximo es ${props.field.max}`] : [])
  ] : [])
])

function normalizeSearchText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-CO')
}

function optionText(option) {
  return typeof option === 'object' && option !== null
    ? option.label ?? option.value ?? ''
    : option
}

function filterOptions(value, update) {
  const query = normalizeSearchText(value).trim()
  update(() => {
    filteredOptions.value = query
      ? props.options.filter((option) => normalizeSearchText(optionText(option)).includes(query))
      : [...props.options]
  })
}

async function handleSelectUpdate(value) {
  model.value = value
  // Restore the full option list after choosing so that a transient filter
  // cannot make the selected label disappear when the menu closes.
  await nextTick()
  filteredOptions.value = [...props.options]
}

watch(() => props.options, (options) => {
  filteredOptions.value = [...options]
}, { deep: true })

function updateValue(value) {
  let nextValue = value
  if (props.field.textOnly) nextValue = String(value ?? '').replace(/[^\p{L}\p{M}\s.'-]/gu, '')
  if (props.field.type === 'number') {
    nextValue = props.field.integer
      ? String(value ?? '').replace(/\D/g, '')
      : String(value ?? '').replace(/[^\d.,-]/g, '')
  }
  if (props.field.type === 'number' && !props.field.integer) {
    const separatorIndex = nextValue.search(/[.,]/)
    if (separatorIndex !== -1) {
      nextValue = `${nextValue.slice(0, separatorIndex + 1)}${nextValue.slice(separatorIndex + 1).replace(/[.,]/g, '')}`
    }
  }
  if (props.field.maxLength) nextValue = String(nextValue).slice(0, props.field.maxLength)
  model.value = nextValue
}

function handleBlur() {
  if (typeof model.value === 'string' && !['password', 'date', 'datetime-local', 'number'].includes(props.field.type)) {
    const trimmed = model.value.trim()
    if (trimmed !== model.value) model.value = trimmed
  }
}

function adjustNumber(direction) {
  const currentValue = Number(String(model.value ?? '').replace(',', '.'))
  const startingValue = Number.isFinite(currentValue) ? currentValue : Number(props.field.min ?? 0)
  const minimum = props.field.min ?? Number.NEGATIVE_INFINITY
  const lengthLimit = props.field.integer && props.field.maxLength
    ? Number('9'.repeat(props.field.maxLength))
    : Number.POSITIVE_INFINITY
  const maximum = Math.min(props.field.max ?? Number.POSITIVE_INFINITY, lengthLimit)
  const nextValue = Math.min(maximum, Math.max(minimum, startingValue + direction * numberStep.value))
  model.value = Number(nextValue.toFixed(3))
}

function readImage(event) {
  imageError.value = ''
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    imageError.value = 'Elige una imagen JPG, PNG, WebP o GIF.'
    return
  }
  if (file.size > MAX_IMAGE_BYTES) {
    imageError.value = 'La imagen debe pesar máximo 1 MB para guardarse localmente.'
    return
  }
  const reader = new FileReader()
  reader.onerror = () => { imageError.value = 'No se pudo leer la imagen. Intenta con otro archivo.' }
  reader.onload = () => {
    const dataUrl = String(reader.result ?? '')
    if (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(dataUrl) || dataUrl.length > 1_500_000) {
      imageError.value = 'La imagen no es válida o supera el límite de almacenamiento local.'
      return
    }
    model.value = dataUrl
  }
  reader.readAsDataURL(file)
}
</script>

<template>
  <div v-if="field.type === 'image'" class="local-image-field">
    <div class="local-image-preview" :class="{ 'local-image-preview-empty': !model }">
      <img v-if="model" :src="model" alt="Vista previa de la imagen" />
      <q-icon v-else name="image" aria-hidden="true" />
    </div>
    <input ref="imageInput" type="file" accept="image/*" class="local-image-input" @change="readImage" />
    <div class="local-image-actions">
      <q-btn type="button" outline dense no-caps icon="upload" :label="model ? 'Cambiar imagen' : 'Cargar imagen'" @click="imageInput?.click()" />
      <q-btn v-if="model" type="button" flat dense no-caps icon="delete_outline" label="Quitar imagen" @click="model = ''; imageError = ''" />
      <small>JPG, PNG, WebP o GIF · máximo 1 MB</small>
    </div>
    <div v-if="imageError" class="local-image-error" role="alert">{{ imageError }}</div>
  </div>
  <div v-else-if="field.type === 'emoji'" class="emoji-picker-control">
    <span class="emoji-picker-preview">{{ model || field.default }}</span>
    <q-btn :id="`field-${field.key}`" type="button" outline no-caps class="emoji-picker-trigger">
      <span>Elegir emoji</span>
      <q-icon name="expand_more" />
      <q-menu anchor="bottom left" self="top left">
        <div class="emoji-picker-grid">
          <q-btn v-for="emoji in emojiOptions" :key="emoji" type="button" flat dense class="emoji-choice" :label="emoji" :aria-label="`Seleccionar ${emoji}`" v-close-popup @click="model = emoji" />
        </div>
      </q-menu>
    </q-btn>
  </div>
  <q-select v-else-if="['ref', 'users', 'farms', 'select', 'select-value'].includes(field.type)"
    :id="`field-${field.key}`" :model-value="model" outlined dense emit-value map-options
    option-label="label" option-value="value" :display-value="selectedOptionLabel"
    :multiple="field.multiple" :options="filteredOptions" :use-chips="field.multiple"
    use-input
    :input-debounce="0" behavior="menu" clearable
    @update:model-value="handleSelectUpdate"
    @filter="filterOptions"
    lazy-rules="ondemand"
    :placeholder="placeholder"
    class="record-select-control"
    :class="{ 'record-select-chips': field.multiple }"
    :rules="field.required ? [value => (Array.isArray(value) ? value.length > 0 : (value !== '' && value !== null && value !== undefined)) || 'Este campo es obligatorio'] : []"
    :disable="disabled">
    <template #no-option><q-item><q-item-section class="text-grey">Sin coincidencias</q-item-section></q-item></template>
  </q-select>
  <q-input v-else :id="`field-${field.key}`" :model-value="model" outlined dense
    :type="inputType"
    :inputmode="field.type === 'number' ? (field.integer ? 'numeric' : 'decimal') : field.type === 'email' ? 'email' : undefined"
    :placeholder="placeholder"
    :maxlength="field.maxLength"
    lazy-rules="ondemand"
    :rules="inputRules"
    @update:model-value="updateValue"
    @blur="handleBlur"
    :input-style="field.type === 'textarea' ? 'min-height: 64px' : undefined">
    <template v-if="field.type === 'number'" #prepend>
      <q-btn flat round dense icon="remove" class="numeric-adjust-button" :disable="disabled" :aria-label="`Disminuir ${field.label}`" @click="adjustNumber(-1)" />
    </template>
    <template v-if="field.type === 'number'" #append>
      <q-btn flat round dense icon="add" class="numeric-adjust-button" :disable="disabled" :aria-label="`Aumentar ${field.label}`" @click="adjustNumber(1)" />
    </template>
    <template v-if="field.type === 'password'" #append>
      <q-btn flat round dense type="button" :icon="passwordVisible ? 'visibility_off' : 'visibility'" :aria-label="passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'" @click="passwordVisible = !passwordVisible" />
    </template>
  </q-input>
</template>
