<script setup>
import { ref } from 'vue'
import { statuses } from '../shared/status.js'
import OrderActionIcon from './OrderActionIcon.vue'
import OrderSecondaryActions from './OrderSecondaryActions.vue'

const props = defineProps({
  order: { type: Object, required: true },
  busy: Boolean,
  overdue: Boolean,
})
const emit = defineEmits(['edit', 'history', 'delete', 'status'])
const more = ref(null)
const moreButton = ref(null)

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat()
const statusClass = { Pending: 'pending', 'In Progress': 'in-progress', Completed: 'completed' }

function changeStatus(event) {
  const status = event.target.value
  event.target.value = props.order.status
  if (!props.busy && status !== props.order.status) emit('status', status)
}

function closeActions() {
  if (!more.value?.open) return
  more.value.open = false
  moreButton.value?.focus()
}

function openAction(action) {
  closeActions()
  emit(action)
}
</script>

<template>
  <tr role="row">
    <td role="cell" class="order-id">#{{ String(order.orderNumber).padStart(4, '0') }}</td>
    <th scope="row" role="rowheader" class="product">{{ order.productName }}</th>
    <td role="cell" class="quantity">
      <span class="mobile-label" aria-hidden="true">Quantity</span>
      {{ numberFormat.format(order.quantity) }}
    </td>
    <td role="cell" class="status-cell">
      <span class="status-control" :class="statusClass[order.status]">
        <select class="status" :aria-label="`Change status for order ${order.orderNumber}`"
          :value="order.status" :aria-disabled="busy" @change="changeStatus">
          <option v-for="status in statuses" :key="status">{{ status }}</option>
        </select>
      </span>
    </td>
    <td role="cell" class="due-date">
      <span class="mobile-label" aria-hidden="true">Due date</span>
      <time :datetime="order.dueDate">{{ dateFormat.format(new Date(order.dueDate)) }}</time>
      <span v-if="overdue" class="due-warning">Overdue</span>
    </td>
    <td role="cell" class="priority-cell" :class="{ 'priority-high': order.priorityScore >= 70 }">
      <span class="mobile-label" aria-hidden="true">Priority</span>
      <span v-if="order.priorityScore !== null" class="priority-score">
        {{ order.priorityScore }}<span class="priority-scale"> / 100</span>
      </span>
      <span v-else aria-label="Completed order has no score">—</span>
      <span v-if="order.priorityScore !== null" class="priority-meter" aria-hidden="true">
        <span :style="{ width: `${order.priorityScore}%` }"></span>
      </span>
      <span v-if="order.priorityDetails" class="priority-reasons">
        {{ order.priorityDetails.urgency }} due date · {{ order.priorityDetails.volume }} quantity
      </span>
      <details v-if="order.priorityDetails" class="priority-details">
        <summary>Score details</summary>
        <span>Due date: {{ order.priorityDetails.urgency }} points</span>
        <span>Quantity: {{ order.priorityDetails.volume }} points</span>
      </details>
    </td>
    <td role="cell" class="row-actions">
      <div class="row-links">
        <button type="button" class="order-action edit-order" :disabled="busy" title="Edit order"
          :aria-label="`Edit order ${order.orderNumber}`" aria-haspopup="dialog" @click="emit('edit')">
          <OrderActionIcon name="edit" />
          Edit
        </button>
        <div class="desktop-row-actions">
          <OrderSecondaryActions :number="order.orderNumber" :busy="busy" @history="emit('history')" @delete="emit('delete')" />
        </div>
        <details ref="more" class="mobile-row-actions" @keydown.esc.stop="closeActions">
          <summary ref="moreButton" class="order-action">More actions</summary>
          <div class="mobile-action-list">
            <OrderSecondaryActions :number="order.orderNumber" :busy="busy" show-labels
              @history="openAction('history')" @delete="openAction('delete')" />
          </div>
        </details>
      </div>
    </td>
  </tr>
</template>
