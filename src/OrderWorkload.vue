<script setup>
defineProps({
  summary: Object,
  activeWindow: String,
  loading: Boolean,
  busy: Boolean,
  error: String,
})
const emit = defineEmits(['select', 'retry'])

const views = [
  { key: 'openCount', label: 'Open orders', window: 'open' },
  { key: 'overdueCount', label: 'Overdue', window: 'overdue' },
  { key: 'upcomingCount', label: 'Due in 7 days', window: 'upcoming' },
]
</script>

<template>
  <section class="queue-summary" aria-label="Workload overview" :aria-busy="loading">
    <button v-for="view in views" :key="view.key" type="button" class="panel summary-button"
      :class="`summary-${view.window}`" :aria-pressed="activeWindow === view.window" :aria-disabled="busy"
      :data-attention="view.window === 'overdue' && summary?.overdueCount > 0 ? '' : undefined"
      @click="!busy && emit('select', view.window)">
      <span class="summary-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"
          stroke-linecap="round" stroke-linejoin="round">
          <path v-if="view.window === 'open'"
            d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 4h6v4H9V4Zm0 8h6m-6 4h6" />
          <template v-else-if="view.window === 'overdue'">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5v5m0 3.5h.01" />
          </template>
          <path v-else d="M7 3.5v4m10-4v4M4 10h16M6 5.5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm3 10 2 2 4-4" />
        </svg>
      </span>
      <span class="summary-copy">
        <span>{{ view.label }}</span>
        <strong>{{ summary?.[view.key] ?? '—' }}</strong>
      </span>
    </button>
    <div v-if="error" class="error load-error summary-error" role="alert">
      <span>Workload counts could not be loaded.</span>
      <button type="button" class="secondary" :disabled="busy" @click="emit('retry')">Retry</button>
    </div>
  </section>
</template>
