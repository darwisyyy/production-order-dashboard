<script setup>
import OrderActionIcon from './OrderActionIcon.vue'

defineProps({ number: Number, busy: Boolean, showLabels: Boolean })
const emit = defineEmits(['history', 'delete'])
</script>

<template>
  <button type="button" class="order-action order-icon-action" :disabled="busy" title="Order history"
    :aria-label="`History for order ${number}`" aria-haspopup="dialog" @click="emit('history')">
    <OrderActionIcon name="history" />
    <span v-if="showLabels">History</span>
  </button>
  <button type="button" class="order-action order-icon-action delete-order" :disabled="busy" title="Delete order"
    :aria-label="`Delete order ${number}`" aria-haspopup="dialog" @click="emit('delete')">
    <OrderActionIcon name="delete" />
    <span v-if="showLabels">Delete</span>
  </button>
</template>
