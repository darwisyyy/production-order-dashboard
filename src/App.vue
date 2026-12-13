<script setup>
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import OrderDashboard from './OrderDashboard.vue'
import OrderGuide from './OrderGuide.vue'
import ThemeButton from './ThemeButton.vue'
import { useOrders } from './orders.js'
import { useSession } from './session.js'

const session = useSession()
const orders = useOrders()
const fields = reactive({ username: 'manager', password: '' })
const registering = ref(false)
const usernameInput = ref(null)
const passwordInput = ref(null)
const guide = ref(null)
onMounted(() => session.check())

function openGuide(event) {
  guide.value.open(event.currentTarget)
}

watch(() => [session.ready, session.user], async ([ready, user]) => {
  if (!ready || user) return
  orders.$reset()
  await nextTick()
  passwordInput.value?.focus()
})

async function switchForm(createAccount) {
  registering.value = createAccount
  session.error = ''
  session.notice = ''
  fields.username = createAccount ? '' : 'manager'
  fields.password = ''
  await nextTick()
  if (createAccount) usernameInput.value?.focus()
  else passwordInput.value?.focus()
}

async function submitCredentials() {
  if (session.busy) return
  await session.authenticate({ ...fields, username: fields.username.trim() }, registering.value)
  if (session.user) {
    registering.value = false
    fields.username = session.user.username
    fields.password = ''
    await nextTick()
    document.getElementById('main')?.focus()
  }
}
</script>

<template>
  <a v-if="session.user" class="skip" href="#main">Skip to orders</a>
  <header class="topbar">
    <div class="shell topbar-content">
      <span class="brand">
        <img src="/production-control.png" width="32" height="32" alt="">
        <span>Production control</span>
      </span>
      <div class="topbar-actions">
        <button v-if="session.user" type="button" class="secondary mobile-help" aria-haspopup="dialog"
          aria-controls="dashboard-manual" @click="openGuide">Help</button>
        <span v-if="session.user" class="account-name" :title="session.user.username">{{ session.user.username }}</span>
        <ThemeButton />
        <button v-if="session.user" type="button" class="topbar-icon" aria-label="Sign out" title="Sign out"
          :aria-busy="session.busy" :disabled="session.busy || orders.loading || orders.summaryLoading || orders.mutation !== null"
          @click="session.signOut()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h5m5-11 4 4-4 4m4-4H9" />
          </svg>
        </button>
      </div>
    </div>
  </header>

  <p v-if="session.user && session.error" class="shell error session-error" role="alert">{{ session.error }}</p>
  <OrderDashboard v-if="session.user">
    <template #help>
      <button type="button" class="secondary desktop-help" aria-haspopup="dialog"
        aria-controls="dashboard-manual" @click="openGuide">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
          stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 6c-2.5-2-5.5-2.5-9-2v15c3.5-.5 6.5 0 9 2m0-15c2.5-2 5.5-2.5 9-2v15c-3.5-.5-6.5 0-9 2m0-15v15" />
        </svg>
        Help
      </button>
    </template>
  </OrderDashboard>
  <main v-else class="shell login-page">
    <section class="panel login-panel" aria-labelledby="login-title">
      <h1 id="login-title">{{ registering ? 'Create an account' : 'Sign in' }}</h1>
      <p v-if="session.ready" class="login-intro">
        {{ registering ? 'Your account starts with an empty order list.' : 'Use the manager account to open the demo orders, or create a new account.' }}
      </p>
      <p v-if="session.notice" class="notice" role="status">{{ session.notice }}</p>
      <p v-if="session.error" class="error" role="alert">{{ session.error }}</p>
      <form v-if="session.ready" class="login-form" @submit.prevent="submitCredentials">
        <div class="field">
          <label for="account-username">Username</label>
          <input id="account-username" ref="usernameInput" v-model="fields.username" name="username" autocomplete="username"
            :pattern="registering ? '[A-Za-z0-9_\\-]{3,32}' : undefined"
            :maxlength="registering ? 32 : undefined" :aria-describedby="registering ? 'username-help' : undefined"
            required :readonly="session.busy">
          <span v-if="registering" id="username-help" class="field-help">3–32 letters, numbers, underscores, or hyphens.</span>
        </div>
        <div class="field">
          <label for="account-password">Password</label>
          <input id="account-password" ref="passwordInput" v-model="fields.password" name="password" type="password"
            :autocomplete="registering ? 'new-password' : 'current-password'"
            :minlength="registering ? 12 : undefined" :maxlength="registering ? 128 : undefined"
            :aria-describedby="registering ? 'password-help' : undefined" required :readonly="session.busy">
          <span v-if="registering" id="password-help" class="field-help">Use 12–128 characters.</span>
        </div>
        <div class="login-actions">
          <button type="submit" class="primary" :disabled="session.busy">
            {{ session.busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in' }}
          </button>
          <button type="button" class="text-button" :disabled="session.busy" @click="switchForm(!registering)">
            {{ registering ? 'Back to sign in' : 'Create account' }}
          </button>
        </div>
      </form>
      <button v-else-if="session.error" type="button" class="secondary" :disabled="session.busy" @click="session.check()">Retry</button>
      <p v-else role="status">Checking session…</p>
    </section>
  </main>
  <OrderGuide v-if="session.user" ref="guide" />
</template>
