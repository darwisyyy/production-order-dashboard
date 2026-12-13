import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { httpServerHandler } from 'cloudflare:node'
import { DurableObject } from 'cloudflare:workers'
import { createApp } from '../server/app.js'
import { createAuth } from '../server/auth.js'
import { createOrderRepository } from '../server/order-repository.js'
import { plantCalendar } from '../server/priority.js'
import { httpsHeaders, securityHeaders } from '../server/response-headers.js'
import { sampleOrders } from '../server/sample-orders.js'
import schema from '../server/schema.sql'
import { createSessionStore } from './sessions.js'

function sqliteAdapter(sql) {
  return {
    exec: (query) => sql.exec(query).toArray(),
    prepare(query) {
      return {
        get: (...args) => sql.exec(query, ...args).toArray()[0],
        all: (...args) => sql.exec(query, ...args).toArray(),
        run: (...args) => sql.exec(query, ...args).toArray(),
      }
    },
  }
}

export class ProductionOrders extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const { storage } = ctx
    const orders = createOrderRepository(sqliteAdapter(storage.sql), schema, (run) => storage.transactionSync(run))
    const timeZone = env.PLANT_TIME_ZONE || 'UTC'
    storage.transactionSync(() => {
      if (storage.kv.get('demo-seeded')) return
      orders.seedManager(sampleOrders(plantCalendar(timeZone)()))
      storage.kv.put('demo-seeded', true)
    })
    const auth = createAuth({
      password: env.MANAGER_PASSWORD,
      accounts: orders.accounts,
      sessions: createSessionStore(storage, env.MANAGER_PASSWORD),
      secure: true,
      clientKey(req) {
        const ip = req.get('CF-Connecting-IP')
        return ip && isIP(ip) ? ip : 'unknown'
      },
    })
    const app = createApp(orders, auth, undefined, { timeZone, https: true })
    app.get('/health', (_req, res) => res.set('Cache-Control', 'no-store').json({ ok: true }))
    this.http = httpServerHandler(createServer(app))
  }

  fetch(request) {
    return this.http.fetch(request)
  }
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname !== '/health' && pathname !== '/api' && !pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request)
    }
    if (!env.MANAGER_PASSWORD) {
      return Response.json({ error: 'The dashboard API is unavailable.' }, {
        status: 503,
        headers: { ...securityHeaders, ...httpsHeaders, 'Cache-Control': 'no-store' },
      })
    }
    return env.ORDERS.getByName('production-control').fetch(request)
  },
}
