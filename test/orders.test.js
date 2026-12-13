import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createApp } from '../server/app.js'
import { createAuth } from '../server/auth.js'
import { openOrders } from '../server/orders.js'
import { dateAfter, priorityBreakdown, priorityScore, utcDate } from '../server/priority.js'
import { validateNewOrder, ValidationError } from '../server/validation.js'

const sample = { productName: 'Mounting plate', quantity: 24, dueDate: '2028-02-29' }
const credentials = { username: 'manager', password: 'fixture-password' }

async function testServer(t, options = {}, appOptions = {}) {
  const orders = openOrders(':memory:')
  const auth = createAuth({ password: credentials.password, accounts: orders.accounts, ...options })
  const server = createApp(orders, auth, undefined, appOptions).listen(0, '127.0.0.1')
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    orders.close()
  })
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/api`
  let cookie

  async function send(path, method = 'GET', body, sessionCookie = cookie, requestHeaders = {}) {
    const headers = { ...requestHeaders }
    if (body) headers['Content-Type'] = 'application/json'
    if (sessionCookie) headers.Cookie = sessionCookie
    const response = await fetch(url + path, { method, headers, body: JSON.stringify(body) })
    return { code: response.status, body: await response.json(), headers: response.headers }
  }

  async function signIn() {
    const result = await send('/session', 'POST', credentials)
    assert.equal(result.code, 200)
    cookie = result.headers.get('set-cookie').split(';')[0]
    return result
  }

  return { orders, send, signIn }
}

test('creation trims the name and persists a new pending order', (t) => {
  const orders = openOrders(':memory:')
  t.after(() => orders.close())
  const order = orders.create({ ...sample, productName: ' Mounting plate ', status: 'Completed' })
  assert.deepEqual({ ...order }, { id: 1, orderNumber: 1, ...sample, status: 'Pending' })
  assert.deepEqual(orders.list({ limit: 25 }), { orders: [{ ...order }], nextCursor: null })
})

test('validation rejects invalid quantities, names, and calendar dates', () => {
  for (const invalid of [
    { quantity: 0 }, { quantity: -4 }, { quantity: 1.5 }, { quantity: '24' },
    { quantity: 2147483648 }, { productName: '   ' }, { dueDate: '2027-02-29' },
    { dueDate: '2028-04-31' }, { dueDate: '2028-2-29' }, { dueDate: '0000-01-01' },
  ]) {
    assert.throws(() => validateNewOrder({ ...sample, ...invalid }), ValidationError)
  }
  assert.deepEqual(validateNewOrder(sample), sample)
})

test('HTTP contract covers order creation, cursor pagination, and status updates', async (t) => {
  const { send: request, signIn } = await testServer(t)
  await signIn()
  const send = (path, method, body) => request('/orders' + path, method, body)

  assert.equal((await send('', 'POST', { ...sample, quantity: 0 })).code, 400)
  const first = await send('', 'POST', sample)
  const second = await send('', 'POST', sample)
  assert.equal(first.code, 201)
  assert.equal(second.code, 201)

  const newest = await send('?limit=1', 'GET')
  assert.deepEqual(newest.body, { orders: [second.body], nextCursor: second.body.id })
  const older = await send(`?limit=1&before=${newest.body.nextCursor}`, 'GET')
  assert.deepEqual(older.body, { orders: [first.body], nextCursor: null })
  assert.equal((await send('?limit=0', 'GET')).code, 400)

  const change = await send(`/${first.body.id}`, 'PATCH', { status: 'In Progress' })
  assert.equal(change.code, 200)
  assert.deepEqual(change.body, { ...first.body, status: 'In Progress' })
  assert.equal((await send('/99', 'PATCH', { status: 'Completed' })).code, 404)
  assert.equal((await send('/bad', 'PATCH', { status: 'Completed' })).code, 400)
  assert.equal((await send(`/${first.body.id}`, 'PATCH', { status: 'Closed' })).code, 400)
})

test('status filters apply before pagination and reflect an updated order', async (t) => {
  const { orders, send, signIn } = await testServer(t)
  await signIn()
  const oldest = orders.create(sample)
  const active = orders.create(sample)
  const newest = orders.create(sample)
  orders.update(active.id, { status: 'In Progress' })
  orders.update(newest.id, { status: 'In Progress' })

  const firstPage = (await send('/orders?status=In+Progress&limit=1')).body
  assert.equal(firstPage.orders[0].id, newest.id)
  assert.equal(firstPage.nextCursor, newest.id)
  const secondPage = (await send(`/orders?status=In+Progress&limit=1&before=${firstPage.nextCursor}`)).body
  assert.equal(secondPage.orders[0].id, active.id)
  assert.equal(secondPage.nextCursor, null)
  assert.equal((await send('/orders?status=Closed')).code, 400)

  const moved = await send(`/orders/${newest.id}`, 'PATCH', { status: 'Completed' })
  assert.equal(moved.code, 200)
  assert.equal(moved.body.priorityScore, null)
  const pending = (await send('/orders?status=Pending')).body
  const completed = (await send('/orders?status=Completed')).body
  assert.deepEqual(pending.orders.map(({ id }) => id), [oldest.id])
  assert.deepEqual(completed.orders, [moved.body])
})

test('order routes require a session and signing out invalidates it', async (t) => {
  const { send, signIn } = await testServer(t)
  assert.equal((await send('/orders')).code, 401)
  assert.equal((await send('/orders', 'POST', sample)).code, 401)
  assert.equal((await send('/orders/1', 'PATCH', { status: 'Completed' })).code, 401)
  assert.equal((await send('/session', 'POST', { ...credentials, password: 'wrong' })).code, 401)
  const login = await signIn()
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/)
  assert.equal((await send('/session')).body.username, 'manager')
  assert.equal((await send('/orders')).code, 200)
  assert.equal((await send('/session/logout', 'POST')).code, 415)
  assert.equal((await send('/session/logout', 'POST', {})).code, 200)
  assert.equal((await send('/orders')).code, 401)
})

test('auth throttles failed sign-ins and expires sessions server-side', async (t) => {
  let time = 0
  let client = 'first-client'
  const { send, signIn } = await testServer(t, { now: () => time, clientKey: () => client })
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal((await send('/session', 'POST', { ...credentials, password: 'wrong' })).code, 401)
  }
  const blocked = await send('/session', 'POST', credentials)
  assert.equal(blocked.code, 429)
  assert.equal(blocked.headers.get('retry-after'), '60')
  client = 'second-client'
  await signIn()
  client = 'first-client'
  assert.equal((await send('/session', 'POST', credentials)).code, 429)
  time += 60_000
  await signIn()
  time += 8 * 60 * 60 * 1000
  assert.equal((await send('/orders')).code, 401)
})

test('security headers and same-origin restrictions protect state-changing routes', async (t) => {
  const { send, signIn } = await testServer(t, {}, { https: true })
  const signedIn = await signIn()
  assert.match(signedIn.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(signedIn.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(signedIn.headers.get('strict-transport-security'), 'max-age=31536000')
  assert.equal(signedIn.headers.get('cache-control'), 'no-store')
  assert.equal((await send('/orders', 'POST', sample, undefined, { 'Sec-Fetch-Site': 'same-site' })).code, 403)
  assert.equal((await send('/orders', 'POST', sample, undefined, { 'Sec-Fetch-Site': 'same-origin' })).code, 201)
})

test('priority increases with urgency and volume and is capped at 100', () => {
  const now = Date.parse('2028-02-20T23:30:00Z')
  const order = { quantity: 24, dueDate: '2028-02-22', status: 'Pending' }
  assert.equal(priorityScore(order, now), 63)
  assert.equal(priorityScore({ ...order, quantity: 110 }, now), 71)
  assert.equal(priorityScore({ ...order, dueDate: '2028-02-21' }, now), 68)
  assert.equal(priorityScore({ ...order, dueDate: '2028-03-06' }, now), 3)
  assert.equal(priorityScore({ ...order, quantity: 900, dueDate: '2028-02-19' }, now), 100)
  assert.equal(priorityScore({ ...order, status: 'Completed' }, now), null)
})

test('the planning queue filters before sorting and keeps tied orders across pages', async (t) => {
  const { orders, send, signIn } = await testServer(t)
  await signIn()
  const today = utcDate()
  const dueDate = dateAfter(today, -2)
  const eligible = [
    orders.create({ productName: 'Réducteur 30', quantity: 120, dueDate }),
    orders.create({ productName: 'Réducteur 50', quantity: 120, dueDate }),
  ]
  const completed = orders.create({ productName: 'Réducteur 70', quantity: 300, dueDate })
  orders.update(completed.id, { status: 'Completed' })
  const upcoming = orders.create({ ...sample, dueDate: dateAfter(today, 7) })
  orders.create({ ...sample, dueDate: dateAfter(today, 8) })

  const summary = await send('/orders/summary')
  assert.deepEqual(summary.body, { today, timeZone: 'UTC', openCount: 4, overdueCount: 2, upcomingCount: 1 })
  const window = await send('/orders?window=upcoming')
  assert.deepEqual(window.body.orders.map(({ id }) => id), [upcoming.id])
  const byId = await send(`/orders?q=%23${upcoming.id}`)
  assert.deepEqual(byId.body.orders.map(({ id }) => id), [upcoming.id])
  assert.equal((await send('/orders?q=%25')).body.orders.length, 0)

  for (const sort of ['priority', 'due']) {
    const query = new URLSearchParams({ sort, q: 'RÉDUCTEUR', window: 'overdue', limit: '1' })
    const first = await send(`/orders?${query}`)
    assert.equal(first.body.orders[0].id, eligible[1].id)
    assert.equal(first.body.orders[0].priorityScore, 82)
    query.set('before', first.body.nextCursor)
    const second = await send(`/orders?${query}`)
    assert.equal(second.body.orders[0].id, eligible[0].id)
    assert.equal(second.body.nextCursor, null)
  }
  assert.equal((await send('/orders?sort=priority&before=1')).code, 400)
  assert.equal((await send('/orders?window=unknown')).code, 400)
})

test('the due-date filter accepts one calendar day or an inclusive range', async (t) => {
  const { orders, send, signIn } = await testServer(t)
  await signIn()
  const first = orders.create({ ...sample, dueDate: '2028-02-28' })
  const last = orders.create(sample)
  orders.create({ ...sample, dueDate: '2028-03-01' })

  for (const field of ['dueFrom', 'dueTo']) {
    const day = await send(`/orders?${field}=2028-02-29`)
    assert.deepEqual(day.body.orders.map(({ id }) => id), [last.id])
  }
  const query = '/orders?dueFrom=2028-02-28&dueTo=2028-02-29&sort=due&limit=1'
  const page = await send(query)
  assert.deepEqual(page.body.orders.map(({ id }) => id), [first.id])
  const next = await send(`${query}&before=${encodeURIComponent(page.body.nextCursor)}`)
  assert.deepEqual(next.body.orders.map(({ id }) => id), [last.id])
  assert.equal(next.body.nextCursor, null)
  assert.equal((await send('/orders?dueFrom=2028-03-01&dueTo=2028-02-28')).code, 400)
  assert.equal((await send('/orders?dueFrom=2027-02-29')).code, 400)
})

test('workload counts, overdue filtering, and scoring use the plant date', async (t) => {
  const now = () => Date.parse('2028-02-28T17:00:00Z')
  const { orders, send, signIn } = await testServer(t, {}, { timeZone: 'Asia/Irkutsk', now })
  await signIn()
  const overdue = orders.create({ ...sample, dueDate: '2028-02-28' })
  orders.create(sample)
  const tomorrow = orders.create({ ...sample, dueDate: '2028-03-01' })

  const summary = await send('/orders/summary')
  assert.deepEqual(summary.body, {
    today: '2028-02-29', timeZone: 'Asia/Irkutsk', openCount: 3, overdueCount: 1, upcomingCount: 2,
  })
  const queue = await send('/orders?window=overdue')
  assert.deepEqual(queue.body.orders.map(({ id }) => id), [overdue.id])
  const score = await send(`/orders?q=%23${tomorrow.orderNumber}`)
  assert.deepEqual(score.body.orders[0].priorityDetails, { urgency: 65, volume: 3 })
  assert.equal(score.body.orders[0].priorityScore, 68)
})

test('sort direction stays consistent across pages and completed orders have no priority rank', async (t) => {
  const { orders, send, signIn } = await testServer(t)
  await signIn()
  const today = utcDate()
  const add = (quantity, days) => orders.create({ ...sample, quantity, dueDate: dateAfter(today, days) }).id
  const firstLow = add(10, 20)
  const secondLow = add(10, 20)
  const high = add(90, -2)
  const firstCompleted = add(80, 6)
  const secondCompleted = add(80, 10)
  orders.update(firstCompleted, { status: 'Completed' })
  orders.update(secondCompleted, { status: 'Completed' })

  const cases = [
    ['newest', 'asc', [firstLow, secondLow, high, firstCompleted, secondCompleted]],
    ['due', 'desc', [secondLow, firstLow, secondCompleted, firstCompleted, high]],
    ['priority', 'asc', [secondLow, firstLow, high, secondCompleted, firstCompleted]],
    ['priority', 'desc', [high, secondLow, firstLow, secondCompleted, firstCompleted]],
  ]
  for (const [sort, direction, expected] of cases) {
    const query = new URLSearchParams({ sort, direction, limit: '2' })
    const actual = []
    for (let page = 0; page < 3; page++) {
      const result = await send(`/orders?${query}`)
      assert.equal(result.code, 200)
      actual.push(...result.body.orders.map(({ id }) => id))
      if (result.body.nextCursor === null) break
      query.set('before', result.body.nextCursor)
    }
    assert.deepEqual(actual, expected)
  }
  assert.equal((await send('/orders?direction=reverse')).code, 400)
})

test('history records creation and successful status changes only', async (t) => {
  const { send, signIn } = await testServer(t)
  assert.equal((await send('/orders/1/history')).code, 401)
  await signIn()
  const created = await send('/orders', 'POST', sample)
  const path = `/orders/${created.body.id}`
  await send(path, 'PATCH', { status: 'In Progress' })
  await send(path, 'PATCH', { status: 'In Progress' })
  assert.equal((await send(path, 'PATCH', { status: 'Invalid' })).code, 400)
  const history = await send(`${path}/history`)
  assert.equal(history.code, 200)
  assert.equal(history.body.hasMore, false)
  assert.deepEqual(history.body.events.map(({ previousStatus, status }) => [previousStatus, status]), [
    ['Pending', 'In Progress'], [null, 'Pending'],
  ])
  assert.ok(history.body.events.every((event) => Number.isFinite(Date.parse(event.recordedAt))))
  assert.equal((await send('/orders/999/history')).code, 404)
})

test('orders can be corrected without changing their history or reusing a visible order ID', async (t) => {
  const { send, signIn } = await testServer(t)
  await signIn()
  const first = (await send('/orders', 'POST', { ...sample, productName: 'Chocolat' })).body
  const second = (await send('/orders', 'POST', sample)).body
  const path = `/orders/${first.id}`
  const changes = {
    orderNumber: 3, productName: 'Chocolate', quantity: 72, status: 'In Progress', dueDate: '2028-03-07',
  }
  const updated = await send(path, 'PATCH', changes)
  assert.equal(updated.code, 200)
  assert.deepEqual(updated.body, {
    id: first.id, ...changes, priorityScore: priorityScore(changes), priorityDetails: priorityBreakdown(changes),
  })

  const collision = await send(path, 'PATCH', { orderNumber: second.orderNumber, productName: 'Unsaved' })
  assert.equal(collision.code, 409)
  assert.equal((await send(path, 'PATCH', { dueDate: '2028-02-30' })).code, 400)
  const found = await send('/orders?q=%233')
  assert.deepEqual(found.body.orders, [updated.body])
  assert.equal((await send('/orders?q=Chocolat')).body.orders[0].productName, 'Chocolate')

  const next = (await send('/orders', 'POST', sample)).body
  assert.equal(next.id, 3)
  assert.equal(next.orderNumber, 4)
  const list = (await send('/orders?limit=1')).body
  assert.equal(list.nextCursor, 4)
  const following = (await send(`/orders?limit=1&before=${list.nextCursor}`)).body
  assert.deepEqual(following.orders, [updated.body])

  const history = await send(`${path}/history`)
  assert.deepEqual(history.body.events.map(({ status }) => status), ['In Progress', 'Pending'])
})

test('deleting an order removes it and never reuses its database ID', async (t) => {
  const { send, signIn } = await testServer(t)
  assert.equal((await send('/orders/1', 'DELETE')).code, 401)
  await signIn()
  const order = (await send('/orders', 'POST', sample)).body
  const path = `/orders/${order.id}`
  await send(path, 'PATCH', { status: 'In Progress' })
  assert.equal((await send(`${path}/history`)).body.events.length, 2)
  const deleted = await send(path, 'DELETE')
  assert.equal(deleted.code, 200)
  assert.deepEqual(deleted.body, { deleted: true, orderNumber: order.orderNumber })
  assert.deepEqual((await send('/orders')).body.orders, [])
  assert.equal((await send('/orders/summary')).body.openCount, 0)
  assert.equal((await send(`${path}/history`)).code, 404)
  assert.equal((await send(path, 'DELETE')).code, 404)

  const replacement = (await send('/orders', 'POST', sample)).body
  assert.ok(replacement.id > order.id)
  assert.equal((await send(`${path}/history`)).code, 404)
})

test('registered accounts start empty and can only access their own orders', async (t) => {
  const { send, signIn, orders } = await testServer(t)
  await signIn()
  const demo = orders.create(sample)

  const register = (fields) => send('/session/register', 'POST', fields, null)
  assert.equal((await register({ username: 'new-user', password: 'short' })).code, 400)
  assert.equal((await register({ username: 'MANAGER', password: 'registered-fixture-password' })).code, 409)
  const account = { username: 'Fresh-User', password: 'registered-fixture-password' }
  const registered = await register(account)
  assert.equal(registered.code, 201)
  assert.deepEqual(registered.body, { username: 'fresh-user' })
  assert.equal((await register({ ...account, username: 'FRESH-USER' })).code, 409)
  const cookie = registered.headers.get('set-cookie').split(';')[0]
  const sendPrivate = (path, method, body) => send(path, method, body, cookie)
  assert.deepEqual((await sendPrivate('/session')).body, { username: 'fresh-user' })
  assert.deepEqual((await sendPrivate('/orders')).body.orders, [])
  assert.equal((await sendPrivate('/orders/summary')).body.openCount, 0)
  assert.equal((await sendPrivate(`/orders/${demo.id}/history`)).code, 404)
  assert.equal((await sendPrivate(`/orders/${demo.id}`, 'PATCH', { status: 'Completed' })).code, 404)
  assert.equal((await sendPrivate(`/orders/${demo.id}`, 'DELETE')).code, 404)

  const personal = await sendPrivate('/orders', 'POST', { ...sample, productName: 'Personal casting', ownerId: null })
  assert.equal(personal.code, 201)
  assert.equal((await sendPrivate('/orders/summary')).body.openCount, 1)
  assert.equal((await sendPrivate(`/orders/${personal.body.id}/history`)).code, 200)
  assert.deepEqual((await send('/orders')).body.orders.map(({ id }) => id), [demo.id])
  assert.equal((await send(`/orders/${personal.body.id}/history`)).code, 404)
  assert.equal((await send(`/orders/${personal.body.id}`, 'PATCH', { status: 'Completed' })).code, 404)
  assert.equal((await send(`/orders/${personal.body.id}`, 'DELETE')).code, 404)

  assert.equal((await sendPrivate('/session/logout', 'POST', {})).code, 200)
  assert.equal((await sendPrivate('/orders')).code, 401)
  assert.equal((await send('/session', 'POST', { ...account, password: 'wrong' }, null)).code, 401)
  const login = await send('/session', 'POST', account, null)
  assert.equal(login.code, 200)
  const loginCookie = login.headers.get('set-cookie').split(';')[0]
  assert.deepEqual((await send('/orders', 'GET', undefined, loginCookie)).body.orders, [personal.body])
  assert.notEqual(orders.accounts.find('fresh-user').passwordHash, account.password)
})

test('existing demo orders survive the ownership migration and new accounts persist', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'production-orders-'))
  const filename = join(directory, 'orders.sqlite')
  t.after(() => {
    for (const suffix of ['', '-wal', '-shm']) rmSync(filename + suffix, { force: true })
    rmdirSync(directory)
  })
  const legacy = new DatabaseSync(filename)
  legacy.exec(`CREATE TABLE production_orders (
    id INTEGER PRIMARY KEY, productName TEXT, quantity INTEGER, status TEXT NOT NULL DEFAULT 'Pending', dueDate TEXT
  ) STRICT;
  INSERT INTO production_orders VALUES (47, 'Existing demo', 5, 'Pending', '2028-02-29')`)
  legacy.close()

  const upgraded = openOrders(filename)
  let account
  try {
    assert.equal(upgraded.list().orders[0].id, 47)
    account = upgraded.accounts.create('new-manager', 'fixture-salt', 'fixture-hash')
    upgraded.create(sample, account.id)
    upgraded.update(47, { status: 'In Progress' })
  } finally {
    upgraded.close()
  }

  const reopened = openOrders(filename)
  try {
    assert.equal(reopened.accounts.find('new-manager').id, account.id)
    assert.equal(reopened.list({ ownerId: account.id }).orders.length, 1)
    assert.deepEqual(reopened.list().orders.map(({ id }) => id), [47])
    assert.equal(reopened.history(47).events[0].status, 'In Progress')
    assert.equal(reopened.history(47, account.id), null)
  } finally {
    reopened.close()
  }
})
