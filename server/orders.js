import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createOrderRepository } from './order-repository.js'

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')

export function openOrders(filename = process.env.DB_PATH || 'data/orders.sqlite') {
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')

  function transaction(run) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = run()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  try {
    return createOrderRepository(db, schema, transaction)
  } catch (error) {
    db.close()
    throw error
  }
}
