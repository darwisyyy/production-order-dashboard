import express from 'express'
import { readOrderQuery } from './order-query.js'
import { plantCalendar, priorityBreakdown } from './priority.js'
import { httpsHeaders, securityHeaders } from './response-headers.js'
import { OrderNumberConflict, positiveInteger, ValidationError } from './validation.js'

function requireOrderId(value) {
  const id = positiveInteger(value)
  if (id === null) throw new ValidationError('Order ID must be a positive integer.')
  return id
}

function withPriority(order, date) {
  const priorityDetails = priorityBreakdown(order, Date.parse(date))
  const priorityScore = priorityDetails ? priorityDetails.urgency + priorityDetails.volume : null
  return { ...order, priorityScore, priorityDetails }
}

export function createApp(orders, auth, staticDir, { timeZone = 'UTC', now = Date.now, https = false } = {}) {
  const plantDate = plantCalendar(timeZone)
  const today = () => plantDate(now())
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set(securityHeaders)
    if (https) res.set(httpsHeaders)
    next()
  })
  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const fetchSite = req.get('Sec-Fetch-Site')
    if (['POST', 'PATCH', 'DELETE'].includes(req.method) && fetchSite && !['same-origin', 'none'].includes(fetchSite)) {
      return res.status(403).json({ error: 'Open the dashboard to make this change.' })
    }
    if (['POST', 'PATCH'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send a JSON request body.' })
    }
    next()
  })
  api.use(express.json({ limit: '16kb' }))
  api.post('/session', auth.signIn)
  api.post('/session/register', auth.register)
  api.get('/session', auth.requireSession, (req, res) => res.json({ username: req.account.username }))
  api.post('/session/logout', auth.signOut)
  api.use('/orders', auth.requireSession)

  api.get('/orders', (req, res) => {
    const query = readOrderQuery(req.query, today())
    const page = orders.list({ ...query, ownerId: req.account.id })
    res.json({ ...page, orders: page.orders.map((order) => withPriority(order, query.today)) })
  })

  api.get('/orders/summary', (req, res) => {
    res.json({ ...orders.summary(today(), req.account.id), timeZone })
  })

  api.get('/orders/:id/history', (req, res) => {
    const history = orders.history(requireOrderId(req.params.id), req.account.id)
    if (!history) return res.status(404).json({ error: 'Production order not found.' })
    res.json(history)
  })

  api.post('/orders', (req, res) => {
    const order = orders.create(req.body, req.account.id)
    res.status(201).json(withPriority(order, today()))
  })

  api.patch('/orders/:id', (req, res) => {
    const order = orders.update(requireOrderId(req.params.id), req.body, req.account.id)
    if (!order) return res.status(404).json({ error: 'Production order not found.' })
    res.json(withPriority(order, today()))
  })

  api.delete('/orders/:id', (req, res) => {
    const order = orders.remove(requireOrderId(req.params.id), req.account.id)
    if (!order) return res.status(404).json({ error: 'Production order not found.' })
    res.json({ deleted: true, orderNumber: order.orderNumber })
  })

  api.use((_req, res) => res.status(404).json({ error: 'API route not found.' }))
  app.use('/api', api)
  if (staticDir) {
    app.get('/_headers', (_req, res) => res.sendStatus(404))
    app.use(express.static(staticDir))
  }

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof ValidationError) return res.status(400).json({ error: error.message })
    if (error instanceof OrderNumberConflict) return res.status(409).json({ error: error.message })
    if (error.status === 400) return res.status(400).json({ error: 'Invalid JSON request.' })
    if (error.status === 413) return res.status(413).json({ error: 'Request body is too large.' })
    if (error.status === 415) return res.status(415).json({ error: 'Unsupported request encoding.' })
    console.error(error)
    res.status(500).json({ error: 'An unexpected error occurred.' })
  })
  return app
}
