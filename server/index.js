import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { createApp } from './app.js'
import { createAuth } from './auth.js'
import { openOrders } from './orders.js'

function readLocalEnv() {
  try {
    return parseEnv(readFileSync('.env', 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

function readLocalPassword() {
  try {
    return readLocalEnv().MANAGER_PASSWORD
  } catch {
    // Keep the last working password if an editor temporarily locks the file.
    return undefined
  }
}

const localEnv = readLocalEnv()
const host = process.env.HOST || localEnv.HOST || '127.0.0.1'
const port = Number(process.env.PORT || localEnv.PORT || 3000)
const loopback = ['127.0.0.1', '::1', 'localhost'].includes(host)
const passwordOverride = process.env.MANAGER_PASSWORD
const configuredPassword = passwordOverride || localEnv.MANAGER_PASSWORD
if (!configuredPassword && !loopback) throw new Error('Set MANAGER_PASSWORD before binding to a non-loopback host.')
const password = configuredPassword || randomBytes(18).toString('base64url')
const orders = openOrders(process.env.DB_PATH || localEnv.DB_PATH)
const auth = createAuth({ password, accounts: orders.accounts,
  readPassword: passwordOverride ? undefined : readLocalPassword, secure: !loopback })
const staticDir = fileURLToPath(new URL('../dist/', import.meta.url))
const timeZone = process.env.PLANT_TIME_ZONE || localEnv.PLANT_TIME_ZONE || 'UTC'
const server = createApp(orders, auth, staticDir, { timeZone }).listen(port, host)
server.once('listening', () => {
  console.log(`Production Orders listening at http://${host}:${server.address().port}`)
  if (!configuredPassword) console.log(`Local sign-in: manager / ${password}`)
})
server.once('error', (error) => {
  console.error(`Could not start Production Orders on ${host}:${port}: ${error.message}`)
  orders.close()
  process.exitCode = 1
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => orders.close()))
}
