<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { defaultSortDirection, sortOptions, windowOptions } from '../shared/order-queue.js'
import { statuses } from '../shared/status.js'
import OrderHistory from './OrderHistory.vue'
import OrderDateFilter from './OrderDateFilter.vue'
import OrderEdit from './OrderEdit.vue'
import OrderDelete from './OrderDelete.vue'
import OrderRow from './OrderRow.vue'
import OrderWorkload from './OrderWorkload.vue'
import { useOrders } from './orders.js'

const orders = useOrders()
const fields = reactive({ productName: '', quantity: '', dueDate: '' })
const formOpen = ref(false)
const productInput = ref(null)
const createButton = ref(null)
const notice = ref(null)
const editingOrder = ref(null)
const editor = ref(null)
const deletingOrder = ref(null)
const deleteDialog = ref(null)
const historyOrder = ref(null)
const search = ref('')
const searchInput = ref(null)
const filtersOpen = ref(false)
const busy = computed(() => orders.loading || orders.summaryLoading || orders.mutation !== null)
const activeFilters = computed(() => {
  const { q, status, window, dueFrom, dueTo } = orders.query
  const chips = []
  if (window !== 'any') chips.push({ key: 'window', label: windowOptions[window], clear: { window: 'any' } })
  if (status !== null) chips.push({ key: 'status', label: status, clear: { status: null } })
  if (q) chips.push({ key: 'search', label: q, clear: { q: '' } })
  if (dueFrom || dueTo) {
    const dates = dueFrom && dueTo && dueFrom !== dueTo ? `${dueFrom} to ${dueTo}` : dueFrom || dueTo
    chips.push({ key: 'date', label: `Due ${dates}`, clear: { dueFrom: '', dueTo: '' } })
  }
  return chips
})
const hasFilters = computed(() => activeFilters.value.length > 0)
const isAscending = computed(() => orders.query.direction === 'asc')
const sortDirectionHint = computed(() => {
  if (orders.query.sort === 'due') {
    return isAscending.value ? 'Earliest first. Switch to latest first.' : 'Latest first. Switch to earliest first.'
  }
  return isAscending.value ? 'Lowest first. Switch to highest first.' : 'Highest first. Switch to lowest first.'
})
const canReset = computed(() => search.value !== '' || hasFilters.value || orders.query.sort !== 'newest' || isAscending.value)

function columnSort(sort) {
  if (orders.query.sort === sort) return isAscending.value ? 'ascending' : 'descending'
}
const filters = [null, ...statuses]

onMounted(() => {
  orders.load()
  orders.loadSummary()
})
watch(() => orders.query.q, (query) => { search.value = query })

async function openForm() {
  orders.actionError = ''
  formOpen.value = true
  await nextTick()
  productInput.value?.focus()
}

async function closeForm() {
  formOpen.value = false
  await nextTick()
  createButton.value?.focus()
}

async function submit() {
  if (busy.value) return
  if (await orders.create({ ...fields })) {
    Object.assign(fields, { productName: '', quantity: '', dueDate: '' })
    search.value = ''
    await closeForm()
  }
}

function loadPage(cursors, query = orders.query) {
  orders.notice = ''
  return orders.load(cursors, query)
}

function applyFilters(updates) {
  if (!busy.value) return loadPage([null], { ...orders.query, ...updates })
}

function changeSort(event) {
  const value = event.target.value
  event.target.value = orders.query.sort
  return applyFilters({ sort: value, direction: defaultSortDirection(value) })
}

function openQueue(window) {
  if (busy.value) return
  if (orders.query.window === window) return applyFilters({ window: 'any' })
  search.value = ''
  return applyFilters({ window, status: null, q: '', dueFrom: '', dueTo: '', sort: 'due', direction: 'asc' })
}

async function removeFilter(chip) {
  if (busy.value) return
  await applyFilters(chip.clear)
  if (!activeFilters.value.some(({ key }) => key === chip.key)) {
    await nextTick()
    searchInput.value?.focus()
  }
}

async function resetFilters() {
  if (busy.value) return
  search.value = ''
  await applyFilters({ q: '', status: null, window: 'any', dueFrom: '', dueTo: '', sort: 'newest', direction: 'desc' })
  if (!canReset.value) {
    await nextTick()
    searchInput.value?.focus()
  }
}

function openEdit(order) {
  orders.actionError = ''
  editingOrder.value = order
}

function closeEdit() {
  editingOrder.value = null
  orders.actionError = ''
}

async function saveOrder(changes) {
  const id = editingOrder.value.id
  if (busy.value || !await orders.update(id, changes)) return
  await nextTick()
  editor.value?.close()
  if (!orders.rows.some((order) => order.id === id)) {
    notice.value?.focus()
  }
}

async function changeStatus(order, status) {
  if (busy.value || !await orders.update(order.id, { status })) return
  if (!orders.rows.some(({ id }) => id === order.id)) {
    await nextTick()
    notice.value?.focus()
  }
}

function openDelete(order) {
  orders.actionError = ''
  deletingOrder.value = order
}

function closeDelete() {
  deletingOrder.value = null
  orders.actionError = ''
}

async function confirmDelete() {
  if (busy.value || !await orders.remove(deletingOrder.value.id)) return
  await nextTick()
  deleteDialog.value?.close()
  notice.value?.focus()
}
</script>

<template>
  <main id="main" class="shell main" tabindex="-1">
    <div class="page-heading">
      <h1 id="list-title">Production orders</h1>
      <div class="page-actions">
        <slot name="help" />
        <button ref="createButton" type="button" class="primary" :disabled="formOpen"
          :aria-expanded="formOpen" aria-controls="create-order" @click="openForm">
          <span aria-hidden="true">+</span> New order
        </button>
      </div>
    </div>

    <div class="feedback">
      <p v-if="orders.notice" ref="notice" class="notice" role="status" tabindex="-1">{{ orders.notice }}</p>
      <p v-if="orders.actionError && !editingOrder && !deletingOrder" class="error" role="alert">{{ orders.actionError }}</p>
      <div v-if="orders.loadError" class="error load-error" role="alert">
        <span>{{ orders.loadError }}</span>
        <button type="button" class="secondary" :disabled="busy" @click="orders.retry()">Retry</button>
      </div>
    </div>

    <section v-show="formOpen" id="create-order" class="panel create-panel" aria-labelledby="create-title">
      <h2 id="create-title">New production order</h2>
      <form class="create-form" @submit.prevent="submit">
        <label class="field">Product name
          <input ref="productInput" v-model.trim="fields.productName" name="productName"
            placeholder="e.g. Aluminium bracket" maxlength="120" required :readonly="orders.mutation === 'create'">
        </label>
        <label class="field">Quantity
          <input v-model.number="fields.quantity" name="quantity" type="number" inputmode="numeric"
            min="1" max="2147483647" step="1" placeholder="0" required :readonly="orders.mutation === 'create'">
        </label>
        <label class="field">Due date
          <input v-model="fields.dueDate" name="dueDate" type="date"
            min="0001-01-01" max="9999-12-31" required :readonly="orders.mutation === 'create'">
        </label>
        <div class="create-actions">
          <button type="button" class="secondary" :disabled="orders.mutation === 'create'" @click="closeForm">Cancel</button>
          <button type="submit" class="primary" :disabled="busy">{{ orders.mutation === 'create' ? 'Creating…' : 'Create order' }}</button>
        </div>
      </form>
    </section>

    <OrderWorkload :summary="orders.summary" :active-window="orders.query.window" :loading="orders.summaryLoading"
      :busy="busy" :error="orders.summaryError" @select="openQueue" @retry="orders.loadSummary()" />

    <section class="panel order-panel" aria-labelledby="list-title" :aria-busy="orders.loading">
      <div class="register-toolbar">
        <div class="filters" role="group" aria-label="Filter by status">
          <button v-for="status in filters" :key="status ?? 'all'" type="button"
            :aria-pressed="orders.query.status === status" :aria-disabled="busy"
            @click="applyFilters({ status, window: status === 'Completed' ? 'any' : orders.query.window })">
            {{ status ?? 'All statuses' }}
          </button>
        </div>
      </div>
      <div class="queue-controls">
        <form class="queue-search" role="search" @submit.prevent="applyFilters({ q: search.trim() })">
          <label class="field">Find an order
            <input ref="searchInput" v-model="search" type="search" maxlength="120" placeholder="Product name or #ID">
          </label>
          <button type="submit" class="secondary" :aria-disabled="busy">Search</button>
        </form>
        <button type="button" class="secondary toggle-filters" :aria-expanded="filtersOpen" aria-controls="queue-tools"
          @click="filtersOpen = !filtersOpen">Filters</button>
        <div id="queue-tools" class="queue-tools" :class="{ 'queue-tools-open': filtersOpen }">
        <OrderDateFilter :from="orders.query.dueFrom" :to="orders.query.dueTo" :busy="busy"
          @apply="applyFilters({ ...$event, window: 'any' })" />
        <div class="queue-sort">
          <label class="field">Sort by
            <select :value="orders.query.sort" :aria-disabled="busy" @change="changeSort">
              <option v-for="(label, value) in sortOptions" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <button type="button" class="secondary sort-direction" :class="{ ascending: isAscending }"
            :aria-label="sortDirectionHint" :title="sortDirectionHint" :aria-disabled="busy"
            @click="applyFilters({ direction: isAscending ? 'desc' : 'asc' })">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 6h8m-8 6h6m-6 6h4M17 5v14m-3-3 3 3 3-3" />
            </svg>
          </button>
        </div>
        <button v-if="canReset && !hasFilters" type="button" class="text-button reset-queue"
          :aria-disabled="busy" @click="resetFilters">Reset</button>
        </div>
      </div>
      <div v-if="hasFilters" class="active-filters" role="group" aria-label="Active filters">
        <button v-for="chip in activeFilters" :key="chip.key" type="button" class="filter-chip"
          :aria-label="`Remove ${chip.label} ${chip.key === 'search' ? 'search' : 'filter'}`"
          :aria-disabled="busy" @click="removeFilter(chip)">
          <span>{{ chip.label }}</span><span aria-hidden="true">×</span>
        </button>
        <button type="button" class="text-button clear-filters" :aria-disabled="busy" @click="resetFilters">Clear all</button>
      </div>
      <div v-if="orders.rows.length" class="table-scroll" role="region" aria-label="Production orders table" tabindex="0">
        <table aria-labelledby="list-title" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader" :aria-sort="columnSort('newest')">Order ID</th>
              <th scope="col" role="columnheader">Product name</th>
              <th scope="col" role="columnheader" class="quantity">Quantity</th>
              <th scope="col" role="columnheader">Status</th>
              <th scope="col" role="columnheader" :aria-sort="columnSort('due')">Due date</th>
              <th scope="col" role="columnheader" class="priority-cell" :aria-sort="columnSort('priority')">Priority</th>
              <th scope="col" role="columnheader" class="action-heading">Actions</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <OrderRow v-for="order in orders.rows" :key="order.id" :order="order"
              :busy="busy"
              :overdue="Boolean(orders.summary && order.status !== 'Completed' && order.dueDate < orders.summary.today)"
              @edit="openEdit(order)" @status="changeStatus(order, $event)"
              @history="historyOrder = order" @delete="openDelete(order)" />
          </tbody>
        </table>
      </div>
      <p v-else-if="orders.loading" class="empty" role="status">Loading orders…</p>
      <p v-else-if="!orders.loadError" class="empty" role="status">
        {{ hasFilters ? 'No orders match this view.' : 'No production orders yet.' }}
      </p>
      <nav v-if="orders.rows.length" class="pagination" aria-label="Order pages">
        <span aria-live="polite">Page {{ orders.cursors.length }} · {{ orders.rows.length }} {{ orders.rows.length === 1 ? 'order' : 'orders' }}</span>
        <div>
          <button type="button" class="secondary" :disabled="busy || orders.cursors.length === 1"
            @click="loadPage(orders.cursors.slice(0, -1))">Previous</button>
          <button type="button" class="secondary" :disabled="busy || orders.nextCursor === null"
            @click="loadPage([...orders.cursors, orders.nextCursor])">Next</button>
        </div>
      </nav>
    </section>
    <OrderEdit v-if="editingOrder" ref="editor" :order="editingOrder" :busy="busy" :error="orders.actionError"
      @save="saveOrder" @close="closeEdit" />
    <OrderHistory v-if="historyOrder" :order="historyOrder" @close="historyOrder = null" />
    <OrderDelete v-if="deletingOrder" ref="deleteDialog" :order="deletingOrder" :busy="busy" :error="orders.actionError"
      @confirm="confirmDelete" @close="closeDelete" />
  </main>
</template>
