import { computed, ref, watch } from 'vue'

function normalizeSearchText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-CO')
}

function optionText(option) {
  return typeof option === 'object' && option !== null
    ? option.label ?? option.value ?? ''
    : option
}

export function useOptionFilter(getOptionsByKey) {
  const optionsByKey = computed(getOptionsByKey)
  const filteredOptions = ref({})

  watch(optionsByKey, (options) => {
    filteredOptions.value = Object.fromEntries(
      Object.entries(options).map(([key, values]) => [key, [...values]])
    )
  }, { immediate: true, deep: true })

  const filterHandlers = Object.fromEntries(Object.keys(optionsByKey.value).map((key) => [
    key,
    (value, update) => {
      const allOptions = optionsByKey.value[key] ?? []
      const query = normalizeSearchText(value).trim()
      update(() => {
        filteredOptions.value = {
          ...filteredOptions.value,
          [key]: query
            ? allOptions.filter((option) => normalizeSearchText(optionText(option)).includes(query))
            : [...allOptions]
        }
      })
    }
  ]))

  return { filteredOptions, filterHandlers }
}
