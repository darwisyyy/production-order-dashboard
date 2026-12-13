import { defineStore } from 'pinia'
import { request } from './api.js'
import { useSession } from './session.js'

const defaultQuery = { status: null, q: '', window: 'any', dueFrom: '', dueTo: '', sort: 'newest', direction: 'desc' }

export const useOrders = defineStore('orders', {
  state: () => ({
    rows: [], query: { ...defaultQuery }, cursors: [null], nextCursor: null, loading: false,
    summary: null, summaryError: '', summaryLoading: false,
    mutation: null, loadError: '', failedPage: null, actionError: '', notice: '',
  }),
  actions: {
    async load(cursors = this.cursors, filters = this.query) {
      this.loading = true
      this.loadError = ''
      this.failedPage = null
      const { status, dueFrom, dueTo, ...options } = filters
      const query = new URLSearchParams(options)
      if (status !== null) query.set('status', status)
      if (dueFrom) query.set('dueFrom', dueFrom)
      if (dueTo) query.set('dueTo', dueTo)
      try {
        for (let pageIndex = cursors.length - 1; pageIndex >= 0; pageIndex--) {
          const cursor = cursors[pageIndex]
          if (cursor === null) query.delete('before')
          else query.set('before', cursor)
          const result = await request(`/orders?${query}`)
          // A status change can move the last order off this page.
          if (!result.orders.length && pageIndex > 0) continue

          this.rows = result.orders
          this.query = { ...filters }
          this.nextCursor = result.nextCursor
          this.cursors = cursors.slice(0, pageIndex + 1)
          return
        }
      } catch (error) {
        if (error.status === 401) useSession().expire()
        else {
          this.loadError = error.message
          this.failedPage = { cursors, filters }
        }
      } finally {
        this.loading = false
      }
    },
    async loadSummary() {
      this.summaryLoading = true
      this.summaryError = ''
      try {
        this.summary = await request('/orders/summary')
      } catch (error) {
        if (error.status === 401) useSession().expire()
        else this.summaryError = error.message
      } finally {
        this.summaryLoading = false
      }
    },
    retry() {
      return this.load(this.failedPage.cursors, this.failedPage.filters)
    },
    async create(fields) {
      this.mutation = 'create'
      this.actionError = ''
      this.notice = ''
      try {
        const order = await request('/orders', 'POST', fields)
        this.notice = `Order #${order.orderNumber} created.`
        this.rows = []
        this.nextCursor = null
        this.cursors = [null]
        this.query = { ...defaultQuery }
        await Promise.all([this.load(), this.loadSummary()])
        return true
      } catch (error) {
        if (error.status === 401) useSession().expire()
        else this.actionError = error.message
        return false
      } finally {
        this.mutation = null
      }
    },
    async update(id, changes) {
      this.mutation = id
      this.actionError = ''
      this.notice = ''
      try {
        const order = await request(`/orders/${id}`, 'PATCH', changes)
        this.notice = Object.keys(changes).length === 1 && changes.status
          ? `Order #${order.orderNumber} marked ${order.status}.`
          : `Order #${order.orderNumber} updated.`
        const leavesView = (this.query.status !== null && this.query.status !== order.status)
          || (this.query.window !== 'any' && order.status === 'Completed')
        this.rows = leavesView ? this.rows.filter((row) => row.id !== id)
          : this.rows.map((row) => row.id === id ? order : row)
        await Promise.all([this.load(), this.loadSummary()])
        return true
      } catch (error) {
        if (error.status === 401) useSession().expire()
        else this.actionError = error.message
        return false
      } finally {
        this.mutation = null
      }
    },
    async remove(id) {
      this.mutation = id
      this.actionError = ''
      this.notice = ''
      try {
        const { orderNumber } = await request(`/orders/${id}`, 'DELETE')
        this.rows = this.rows.filter((order) => order.id !== id)
        this.notice = `Order #${orderNumber} deleted.`
        await Promise.all([this.load(), this.loadSummary()])
        return true
      } catch (error) {
        if (error.status === 401) useSession().expire()
        else this.actionError = error.message
        return false
      } finally {
        this.mutation = null
      }
    },
  },
})
