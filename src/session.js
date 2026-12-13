import { defineStore } from 'pinia'
import { request } from './api.js'

export const useSession = defineStore('session', {
  state: () => ({ user: null, busy: false, ready: false, error: '', notice: '' }),
  actions: {
    async check() {
      this.busy = true
      this.error = ''
      try {
        this.user = await request('/session')
        this.ready = true
      } catch (error) {
        if (error.status === 401) this.ready = true
        else this.error = error.message
      } finally {
        this.busy = false
      }
    },
    async authenticate(fields, registering) {
      this.busy = true
      this.error = ''
      this.notice = ''
      try {
        this.user = await request(registering ? '/session/register' : '/session', 'POST', fields)
      } catch (error) {
        this.error = error.message
      } finally {
        this.busy = false
      }
    },
    async signOut() {
      this.busy = true
      this.error = ''
      try {
        await request('/session/logout', 'POST', {})
        this.user = null
      } catch (error) {
        this.error = error.message
      } finally {
        this.busy = false
      }
    },
    expire() {
      this.user = null
      this.error = ''
      this.notice = 'Your session ended. Sign in again.'
    },
  },
})
