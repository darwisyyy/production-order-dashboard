<script setup>
import { onMounted, ref } from 'vue'

defineProps({ order: { type: Object, required: true }, busy: Boolean, error: String })
const emit = defineEmits(['confirm', 'close'])
const dialog = ref(null)

function close() {
  dialog.value?.close()
}

defineExpose({ close })
onMounted(() => dialog.value.showModal())
</script>

<template>
  <dialog ref="dialog" class="order-dialog delete-dialog" aria-labelledby="delete-title" aria-describedby="delete-warning"
    @cancel="busy && $event.preventDefault()" @close="emit('close')">
    <header class="dialog-header">
      <h2 id="delete-title">Delete order #{{ String(order.orderNumber).padStart(4, '0') }}?</h2>
    </header>
    <p id="delete-warning" class="delete-warning">
      This will permanently remove <strong>{{ order.productName }}</strong> and its status history.
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="edit-actions">
      <button type="button" class="secondary" :disabled="busy" autofocus @click="close">Cancel</button>
      <button type="button" class="primary danger" :disabled="busy" @click="emit('confirm')">
        {{ busy ? 'Deleting…' : 'Delete order' }}
      </button>
    </div>
  </dialog>
</template>
