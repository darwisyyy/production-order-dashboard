import { defaultSortDirection, orderPageSize } from '../shared/order-queue.js'
import { dateAfter, priorityScoreSql, utcDate } from './priority.js'
import { OrderNumberConflict, positiveInteger, validateNewOrder, validateOrderUpdate, validateStatus } from './validation.js'

const displayedNumber = 'COALESCE(orderNumber, id)'
const columns = `id, ${displayedNumber} AS orderNumber, productName, quantity, status, dueDate`

function initializeSchema(db, schema, transaction) {
  transaction(() => {
    db.exec(schema)
    const fields = db.prepare('PRAGMA table_info(production_orders)').all()
    if (!fields.some((field) => field.name === 'ownerId')) {
      db.exec('ALTER TABLE production_orders ADD COLUMN ownerId INTEGER REFERENCES accounts (id)')
    }
    if (!fields.some((field) => field.name === 'orderNumber')) {
      db.exec('ALTER TABLE production_orders ADD COLUMN orderNumber INTEGER CHECK (orderNumber > 0)')
    }
    if (!fields.some((field) => field.name === 'productSearchName')) {
      db.exec("ALTER TABLE production_orders ADD COLUMN productSearchName TEXT NOT NULL DEFAULT ''")
      const setSearchName = db.prepare('UPDATE production_orders SET productSearchName = ? WHERE id = ?')
      for (const { id, productName } of db.prepare('SELECT id, productName FROM production_orders').all()) {
        setSearchName.run(productName.toLowerCase(), id)
      }
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS production_orders_workspace_number
        ON production_orders (COALESCE(ownerId, 0), COALESCE(orderNumber, id));
      CREATE INDEX IF NOT EXISTS production_orders_owner_id ON production_orders (ownerId, id DESC);
      CREATE INDEX IF NOT EXISTS production_orders_owner_status ON production_orders (ownerId, status, id DESC);
      CREATE INDEX IF NOT EXISTS production_orders_owner_due ON production_orders (ownerId, dueDate, id DESC);
      DROP INDEX IF EXISTS production_orders_status_id;
      DROP INDEX IF EXISTS production_orders_due_id;
    `)
  })
}

function readPage(db, options) {
  const {
    limit = orderPageSize, status, before, sort = 'newest', direction = defaultSortDirection(sort), window = 'any', dueFrom, dueTo,
    search = '', today = utcDate(), ownerId = null,
  } = options
  const filters = ['ownerId IS ?']
  const args = [ownerId]
  if (status !== undefined) {
    filters.push('status = ?')
    args.push(status)
  }
  if (window !== 'any') filters.push("status <> 'Completed'")
  if (window === 'overdue') {
    filters.push('dueDate < ?')
    args.push(today)
  }
  if (window === 'upcoming') {
    filters.push('dueDate BETWEEN ? AND ?')
    args.push(today, dateAfter(today, 7))
  }
  if (dueFrom !== undefined) {
    filters.push('dueDate BETWEEN ? AND ?')
    args.push(dueFrom, dueTo)
  }
  if (search) {
    const number = positiveInteger(search.replace(/^#/, ''))
    if (search.startsWith('#')) {
      filters.push(`${displayedNumber} = ?`)
      args.push(number)
    } else {
      filters.push(`(instr(productSearchName, ?) > 0 OR ${displayedNumber} = ?)`)
      args.push(search.toLowerCase(), number)
    }
  }
  let query
  let nextCursor
  const ascending = direction === 'asc'
  const sqlDirection = ascending ? 'ASC' : 'DESC'
  const after = ascending ? '>' : '<'
  if (sort === 'priority') {
    const cursorClause = before ? `WHERE sortScore ${after} ? OR (sortScore = ? AND id < ?)` : ''
    query = `WITH ranked AS (
      SELECT ${columns}, COALESCE(${priorityScoreSql}, ?) AS sortScore
      FROM production_orders WHERE ${filters.join(' AND ')}
    )
    SELECT * FROM ranked ${cursorClause} ORDER BY sortScore ${sqlDirection}, id DESC LIMIT ?`
    // Completed orders have no score and follow scored orders in both directions.
    args.unshift(today, ascending ? 101 : -1)
    if (before) args.push(before.score, before.score, before.id)
    nextCursor = (row) => `${today}:${row.sortScore}:${row.id}`
  } else {
    const orderBy = sort === 'due' ? `dueDate ${sqlDirection}, id DESC` : `orderNumber ${sqlDirection}`
    if (before && sort === 'due') {
      filters.push(`(dueDate ${after} ? OR (dueDate = ? AND id < ?))`)
      args.push(before.date, before.date, before.id)
    } else if (before) {
      filters.push(`${displayedNumber} ${after} ?`)
      args.push(before.id)
    }
    query = `SELECT ${columns} FROM production_orders WHERE ${filters.join(' AND ')} ORDER BY ${orderBy} LIMIT ?`
    nextCursor = sort === 'due' ? (row) => `${row.dueDate}:${row.id}` : (row) => row.orderNumber
  }
  const rows = db.prepare(query).all(...args, limit + 1)
  const orders = rows.slice(0, limit).map(({ sortScore, ...row }) => row)
  return { orders, nextCursor: rows.length > limit ? nextCursor(rows[limit - 1]) : null }
}

export function createOrderRepository(db, schema, transaction) {
  initializeSchema(db, schema, transaction)
  const createAccount = db.prepare(`INSERT INTO accounts (username, salt, passwordHash) VALUES (?, ?, ?)
    ON CONFLICT (username) DO NOTHING RETURNING id, username`)
  const findAccount = db.prepare('SELECT id, username, salt, passwordHash FROM accounts WHERE username = ?')
  // A custom order number can already be using the next automatically assigned number.
  const insert = db.prepare(`WITH RECURSIVE available(number) AS (
      SELECT lastId + 1 FROM order_id_sequence WHERE singleton = 1
      UNION ALL
      SELECT number + 1 FROM available WHERE EXISTS (
        SELECT 1 FROM production_orders
        WHERE COALESCE(ownerId, 0) = COALESCE(?, 0) AND ${displayedNumber} = available.number
      )
    )
    INSERT INTO production_orders (id, productName, productSearchName, quantity, dueDate, ownerId, status, orderNumber)
    SELECT (SELECT lastId + 1 FROM order_id_sequence WHERE singleton = 1), ?, ?, ?, ?, ?, ?, MAX(number)
    FROM available RETURNING ${columns}`)
  const update = db.prepare(`UPDATE production_orders
    SET orderNumber = ?, productName = ?, productSearchName = ?, quantity = ?, status = ?, dueDate = ?
    WHERE id = ? AND ownerId IS ? RETURNING ${columns}`)
  const summary = db.prepare(`SELECT COUNT(*) AS openCount,
    COUNT(*) FILTER (WHERE dueDate < ?) AS overdueCount,
    COUNT(*) FILTER (WHERE dueDate BETWEEN ? AND ?) AS upcomingCount
    FROM production_orders WHERE ownerId IS ? AND status <> 'Completed'`)
  const findOrder = db.prepare(`SELECT ${columns} FROM production_orders WHERE id = ? AND ownerId IS ?`)
  const history = db.prepare(`SELECT id, previousStatus, status, recordedAt FROM production_order_events
    WHERE orderId = ? ORDER BY id DESC LIMIT 51`)
  const deleteHistory = db.prepare('DELETE FROM production_order_events WHERE orderId = ?')
  const deleteOrder = db.prepare('DELETE FROM production_orders WHERE id = ? AND ownerId IS ?')

  function createOrder(body, ownerId = null, status = 'Pending') {
    const { productName, quantity, dueDate } = validateNewOrder(body)
    return insert.get(ownerId, productName, productName.toLowerCase(), quantity, dueDate, ownerId, status)
  }

  return {
    accounts: {
      create(username, salt, passwordHash) {
        return createAccount.get(username, salt, passwordHash)
      },
      find(username) {
        return findAccount.get(username)
      },
    },
    list(options = {}) {
      return readPage(db, options)
    },
    summary(today, ownerId = null) {
      return { ...summary.get(today, today, dateAfter(today, 7), ownerId), today }
    },
    history(id, ownerId = null) {
      if (!findOrder.get(id, ownerId)) return null
      const events = history.all(id)
      return { events: events.slice(0, 50), hasMore: events.length > 50 }
    },
    create: createOrder,
    seedManager(samples) {
      return transaction(() => {
        const existing = readPage(db, { limit: samples.length }).orders
        const names = new Set(existing.map(({ productName }) => productName.toLowerCase()))
        const missing = samples.filter(({ productName }) => !names.has(productName.toLowerCase()))
        const additions = missing.slice(0, samples.length - existing.length)
        for (const sample of additions) createOrder(sample, null, validateStatus(sample))
        return additions.length
      })
    },
    update(id, body, ownerId = null) {
      try {
        return transaction(() => {
          const current = findOrder.get(id, ownerId)
          if (!current) return
          const { orderNumber, productName, quantity, status, dueDate } = validateOrderUpdate(body, current)
          return update.get(orderNumber, productName, productName.toLowerCase(), quantity, status, dueDate, id, ownerId)
        })
      } catch (error) {
        if (error.errcode === 2067 || error.message.includes('production_orders_workspace_number')) {
          throw new OrderNumberConflict('That Order ID is already in use in this workspace.')
        }
        throw error
      }
    },
    remove(id, ownerId = null) {
      return transaction(() => {
        const order = findOrder.get(id, ownerId)
        if (order) {
          deleteHistory.run(id)
          deleteOrder.run(id, ownerId)
        }
        return order
      })
    },
    close() {
      db.close()
    },
  }
}
