<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({ from: String, to: String, busy: Boolean })
const emit = defineEmits(['apply'])
const picker = ref(null)
const summary = ref(null)
const fromInput = ref('')
const toInput = ref('')
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
const hasRange = computed(() => props.from && props.to && props.from !== props.to)
const selectedDates = computed(() => {
  if (hasRange.value) return dateFormat.formatRange(new Date(props.from), new Date(props.to))
  const date = props.from || props.to
  return date ? dateFormat.format(new Date(date)) : ''
})
const invalidRange = computed(() => fromInput.value && toInput.value && fromInput.value > toInput.value)

function fillSavedDates() {
  if (!picker.value?.open) return
  fromInput.value = props.from
  toInput.value = props.to
}

watch(() => [props.from, props.to], fillSavedDates)

function closePicker() {
  picker.value.open = false
  summary.value.focus()
}

function applyDates(dueFrom, dueTo) {
  if (props.busy) return
  emit('apply', { dueFrom, dueTo })
  closePicker()
}
</script>

<template>
  <details ref="picker" class="date-filter" @toggle="fillSavedDates" @keydown.esc="closePicker">
    <summary ref="summary" class="secondary" :title="selectedDates || undefined">
      <span>Due date</span>
      <span v-if="selectedDates" class="date-filter-selection">{{ selectedDates }}</span>
    </summary>
    <form class="panel date-filter-form" @submit.prevent="!invalidRange && applyDates(fromInput, toInput)">
      <p class="date-filter-help">Choose one date for a single day, or both dates for an inclusive range.</p>
      <div class="date-filter-inputs">
        <label class="field">From
          <input v-model="fromInput" type="date" min="0001-01-01" max="9999-12-31">
        </label>
        <label class="field">To
          <input v-model="toInput" type="date" min="0001-01-01" max="9999-12-31">
        </label>
      </div>
      <p v-if="invalidRange" class="date-filter-error" role="alert">The start date must be on or before the end date.</p>
      <div class="date-filter-actions">
        <button v-if="selectedDates" type="button" class="text-button" :disabled="busy" @click="applyDates('', '')">Clear dates</button>
        <button type="submit" class="primary" :disabled="busy || invalidRange || (!fromInput && !toInput)">Apply dates</button>
      </div>
    </form>
  </details>
</template>
