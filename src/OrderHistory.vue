<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { request } from './api.js'
import { useSession } from './session.js'

const props = defineProps({ order: { type: Object, required: true } })
const emit = defineEmits(['close'])
const dialog = ref(null)
const history = ref(null)
const loading = ref(true)
const error = ref('')
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
let mounted = true

async function load() {
  loading.value = true
  error.value = ''
  try {
    history.value = await request(`/orders/${props.order.id}/history`)
  } catch (failure) {
    if (!mounted) return
    if (failure.status === 401) useSession().expire()
    else error.value = failure.message
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  dialog.value.showModal()
  load()
})
onUnmounted(() => { mounted = false })
</script>

<template>
  <dialog ref="dialog" class="order-dialog" aria-labelledby="history-title" @close="emit('close')">
    <header class="dialog-header">
      <div>
        <h2 id="history-title">Order #{{ String(order.orderNumber).padStart(4, '0') }} history</h2>
        <p>{{ order.productName }}</p>
      </div>
      <button type="button" class="secondary" autofocus @click="dialog.close()">Close</button>
    </header>
    <p v-if="loading" role="status">Loading history…</p>
    <div v-else-if="error" role="alert" class="error load-error">
      <span>{{ error }}</span>
      <button type="button" class="secondary" @click="load">Retry</button>
    </div>
    <template v-else-if="history.events.length">
      <ol class="history-events">
        <li v-for="event in history.events" :key="event.id">
          <span v-if="event.previousStatus">{{ event.previousStatus }} → {{ event.status }}</span>
          <span v-else>Order created as {{ event.status }}</span>
          <time :datetime="event.recordedAt">{{ dateFormat.format(new Date(event.recordedAt)) }}</time>
        </li>
      </ol>
      <p v-if="history.hasMore" class="history-note">Showing the latest 50 events.</p>
    </template>
    <p v-else class="history-note">This order has no recorded events yet.</p>
  </dialog>
</template>
