import { createHash } from 'node:crypto'

export function createSessionStore(storage, password) {
  const { sql } = storage
  const passwordDigest = createHash('sha256').update(password).digest('hex')
  storage.transactionSync(() => {
    sql.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        tokenHash TEXT PRIMARY KEY,
        accountId INTEGER,
        username TEXT NOT NULL,
        expiresAt INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS auth_settings (
        singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
        managerPasswordDigest TEXT NOT NULL
      ) STRICT;
    `)
    const current = sql.exec('SELECT managerPasswordDigest FROM auth_settings WHERE singleton = 1').toArray()[0]
    if (current?.managerPasswordDigest === passwordDigest) return
    sql.exec('DELETE FROM sessions WHERE accountId IS NULL')
    sql.exec(`INSERT INTO auth_settings VALUES (1, ?)
      ON CONFLICT (singleton) DO UPDATE SET managerPasswordDigest = excluded.managerPasswordDigest`, passwordDigest)
  })

  function getSession({ accountId, username, expiresAt }) {
    return { account: { id: accountId, username }, expiresAt }
  }

  return {
    get size() {
      return sql.exec('SELECT COUNT(*) AS count FROM sessions').one().count
    },
    get(tokenHash) {
      if (!tokenHash) return
      const row = sql.exec('SELECT accountId, username, expiresAt FROM sessions WHERE tokenHash = ?', tokenHash).toArray()[0]
      if (row) return getSession(row)
    },
    set(tokenHash, { account, expiresAt }) {
      sql.exec('INSERT INTO sessions VALUES (?, ?, ?, ?)', tokenHash, account.id, account.username, expiresAt)
    },
    delete(tokenHash) {
      if (tokenHash) sql.exec('DELETE FROM sessions WHERE tokenHash = ?', tokenHash)
    },
    *keys() {
      const first = sql.exec('SELECT tokenHash FROM sessions ORDER BY expiresAt, rowid LIMIT 1').toArray()[0]
      if (first) yield first.tokenHash
    },
    *[Symbol.iterator]() {
      for (const row of sql.exec('SELECT tokenHash, accountId, username, expiresAt FROM sessions').toArray()) {
        yield [row.tokenHash, getSession(row)]
      }
    },
  }
}
