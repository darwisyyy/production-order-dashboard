<script setup>
import { ref } from 'vue'
import { orderPageSize } from '../shared/order-queue.js'
import OrderActionIcon from './OrderActionIcon.vue'

const manual = ref(null)
let opener

function open(button) {
  opener = button
  manual.value.showModal()
  manual.value.scrollTop = 0
}

function restoreFocus() {
  opener?.focus()
  opener = null
}

defineExpose({ open })
</script>

<template>
  <dialog id="dashboard-manual" ref="manual" class="order-dialog guide-dialog" aria-labelledby="manual-title"
    @close="restoreFocus">
    <header class="dialog-header">
      <h2 id="manual-title">Dashboard manual</h2>
      <button type="button" class="secondary" autofocus @click="manual.close()">Close</button>
    </header>
    <div class="guide-content">
      <section>
        <h3>Quick start</h3>
        <ol>
          <li>Select <strong>New order</strong> and enter the product name, quantity, and due date.</li>
          <li>Open <strong>Overdue</strong>, use an order’s status badge to choose <strong>Completed</strong>, then find the order in the <strong>Completed</strong> filter and open <strong>History</strong> to verify the change.</li>
          <li>Search by product name or by an ID such as #0004. Remove a filter with its × button or reset them with <strong>Clear all</strong>.</li>
          <li>Pick one due date or an inclusive date range. Choose a sort field and use the arrow to reverse it. Each page shows up to {{ orderPageSize }} matches.</li>
        </ol>
        <p>On mobile, open <strong>Filters</strong> for date and sort options, and <strong>More actions</strong> for <strong>History</strong> and <strong>Delete</strong>.</p>
      </section>
      <section>
        <h3>Order actions</h3>
        <dl class="guide-actions">
          <div>
            <dt><OrderActionIcon name="edit" /> Edit</dt>
            <dd>Correct the order ID, product name, quantity, status, or due date.</dd>
          </div>
          <div>
            <dt><OrderActionIcon name="history" /> History</dt>
            <dd>See when an order was created and when its status changed.</dd>
          </div>
          <div>
            <dt><OrderActionIcon name="delete" /> Delete</dt>
            <dd>Confirm to permanently remove the order and its history.</dd>
          </div>
        </dl>
      </section>
      <section>
        <h3>How priority is scored</h3>
        <p>Orders due today or overdue get 70 urgency points. Subtract 5 for each day remaining, down to zero. Add 1 point per 10 units, rounded up, to a maximum of 30.</p>
        <p>Example for 120 units due in two days</p>
        <p class="guide-example">60 due-date points + 12 quantity points = 72/100</p>
        <p>Completed orders have no score. Overdue dates and priority use the plant calendar.</p>
      </section>
    </div>
  </dialog>
</template>
