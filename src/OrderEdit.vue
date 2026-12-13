<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { statuses } from '../shared/status.js'

const props = defineProps({
  order: { type: Object, required: true },
  busy: Boolean,
  error: String,
})
const emit = defineEmits(['save', 'close'])
const dialog = ref(null)
const { orderNumber, productName, quantity, status, dueDate } = props.order
const fields = reactive({ orderNumber, productName, quantity, status, dueDate })
const changes = computed(() => Object.fromEntries(
  Object.entries(fields).filter(([field, value]) => value !== props.order[field]),
))
const hasChanges = computed(() => Object.keys(changes.value).length > 0)

function close() {
  dialog.value?.close()
}

defineExpose({ close })
onMounted(() => dialog.value.showModal())
</script>

<template>
  <dialog ref="dialog" class="order-dialog" aria-labelledby="edit-title"
    @cancel="busy && $event.preventDefault()" @close="emit('close')">
    <header class="dialog-header">
      <h2 id="edit-title">Edit order #{{ String(order.orderNumber).padStart(4, '0') }}</h2>
    </header>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form class="edit-form" @submit.prevent="hasChanges && !busy && emit('save', changes)">
      <label class="field">Order ID
        <input v-model.number="fields.orderNumber" type="number" inputmode="numeric"
          min="1" max="9007199254740991" step="1" required :readonly="busy">
      </label>
      <div class="field">
        <label for="edit-order-status">Status</label>
        <select id="edit-order-status" v-model="fields.status" :disabled="busy">
          <option v-for="option in statuses" :key="option">{{ option }}</option>
        </select>
      </div>
      <label class="field edit-product">Product name
        <input v-model.trim="fields.productName" maxlength="120" required autofocus :readonly="busy">
      </label>
      <label class="field">Quantity
        <input v-model.number="fields.quantity" type="number" inputmode="numeric"
          min="1" max="2147483647" step="1" required :readonly="busy">
      </label>
      <label class="field">Due date
        <input v-model="fields.dueDate" type="date" min="0001-01-01" max="9999-12-31" required :readonly="busy">
      </label>
      <div class="edit-actions">
        <button type="button" class="secondary" :disabled="busy" @click="close">Cancel</button>
        <button type="submit" class="primary" :disabled="busy || !hasChanges">{{ busy ? 'Saving…' : 'Save changes' }}</button>
      </div>
    </form>
  </dialog>
</template>
