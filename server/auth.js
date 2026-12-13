import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { ValidationError } from './validation.js'

const cookieName = 'production_order_session'
const sessionDuration = 8 * 60 * 60 * 1000
const attemptWindow = 60 * 1000
const maxSessions = 50
const maxSignInAttempts = 10
const maxRegistrationAttempts = 5
const maxPasswordChecks = 3
const maxTrackedClients = 2048
const digestManagerPassword = (value) => createHash('sha256').update(value).digest()
const deriveKey = promisify(scrypt)
const passwordCost = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const manager = { id: null, username: 'manager' }

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function readToken(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)production_order_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  return token && createHash('sha256').update(token).digest('hex')
}

function createAttemptLimiter(limit) {
  const clients = new Map()
  return {
    retryAfter(key, now) {
      let window = clients.get(key)
      if (!window || window.expiresAt <= now) {
        for (const [client, current] of clients) {
          if (current.expiresAt > now) break
          clients.delete(client)
        }
        if (clients.size >= maxTrackedClients) clients.delete(clients.keys().next().value)
        window = { count: 0, expiresAt: now + attemptWindow }
        clients.set(key, window)
      }
      if (window.count >= limit) return Math.max(1, Math.ceil((window.expiresAt - now) / 1000))
      window.count++
      return 0
    },
    clear() {
      clients.clear()
    },
  }
}

export function createAuth({
  password, accounts, readPassword, secure = false, now = Date.now, sessions = new Map(),
  clientKey = (req) => req.socket.remoteAddress || 'unknown',
}) {
  let managerPasswordDigest = digestManagerPassword(password)
  const cookie = { httpOnly: true, sameSite: 'strict', secure, path: '/api' }
  const signInAttempts = createAttemptLimiter(maxSignInAttempts)
  const registrationAttempts = createAttemptLimiter(maxRegistrationAttempts)
  let activeDerivations = 0

  async function hashPassword(value, salt) {
    if (activeDerivations >= maxPasswordChecks) return null
    activeDerivations++
    try {
      return await deriveKey(value, salt, 32, passwordCost)
    } finally {
      activeDerivations--
    }
  }

  function busyResponse(res) {
    return res.set('Retry-After', '1').status(429).json({ error: 'Too many requests. Try again shortly.' })
  }

  function refreshManagerPassword() {
    const current = readPassword?.()
    if (!current) return
    const currentDigest = digestManagerPassword(current)
    if (timingSafeEqual(managerPasswordDigest, currentDigest)) return
    managerPasswordDigest = currentDigest
    for (const [token, session] of sessions) {
      if (session.account.id === manager.id) sessions.delete(token)
    }
    signInAttempts.clear()
  }

  function issueSession(req, res, { id, username }) {
    const time = now()
    for (const [token, session] of sessions) {
      if (session.expiresAt <= time) sessions.delete(token)
    }
    sessions.delete(readToken(req))
    if (sessions.size >= maxSessions) sessions.delete(sessions.keys().next().value)
    const token = randomBytes(32).toString('hex')
    sessions.set(createHash('sha256').update(token).digest('hex'), { account: { id, username }, expiresAt: time + sessionDuration })
    return res.cookie(cookieName, token, { ...cookie, maxAge: sessionDuration }).json({ username })
  }

  function requireSession(req, res, next) {
    refreshManagerPassword()
    const token = readToken(req)
    const session = sessions.get(token)
    if (session && session.expiresAt > now()) {
      req.account = session.account
      return next()
    }
    sessions.delete(token)
    return res.status(401).json({ error: 'Sign in to access production orders.' })
  }

  function rejectSignIn(res) {
    return res.status(401).json({ error: 'Incorrect username or password.' })
  }

  return {
    requireSession,
    async register(req, res) {
      const username = normalizeUsername(req.body?.username)
      const value = req.body?.password
      if (!/^[a-z0-9_-]{3,32}$/.test(username)) {
        throw new ValidationError('Use 3–32 letters, numbers, underscores, or hyphens for your username.')
      }
      if (typeof value !== 'string' || value.length < 12 || value.length > 128 || !value.trim()) {
        throw new ValidationError('Enter a password between 12 and 128 characters.')
      }
      const retryAfter = registrationAttempts.retryAfter(clientKey(req), now())
      if (retryAfter) {
        return res.set('Retry-After', String(retryAfter))
          .status(429).json({ error: 'Too many registration attempts. Try again in a minute.' })
      }
      if (username === manager.username || accounts.find(username)) {
        return res.status(409).json({ error: 'That username is already taken.' })
      }
      const salt = randomBytes(16)
      const hash = await hashPassword(value, salt)
      if (!hash) return busyResponse(res)
      const account = accounts.create(username, salt.toString('hex'), hash.toString('hex'))
      if (!account) return res.status(409).json({ error: 'That username is already taken.' })
      return issueSession(req, res.status(201), account)
    },
    async signIn(req, res) {
      refreshManagerPassword()
      const retryAfter = signInAttempts.retryAfter(clientKey(req), now())
      if (retryAfter) {
        return res.set('Retry-After', String(retryAfter))
          .status(429).json({ error: 'Too many sign-in attempts. Try again in a minute.' })
      }
      const username = normalizeUsername(req.body?.username)
      const candidate = req.body?.password
      if (typeof candidate !== 'string') return rejectSignIn(res)

      if (username === manager.username) {
        if (!timingSafeEqual(digestManagerPassword(candidate), managerPasswordDigest)) {
          return rejectSignIn(res)
        }
        return issueSession(req, res, manager)
      }

      if (candidate.length > 128) return rejectSignIn(res)
      const account = accounts.find(username)
      if (!account) return rejectSignIn(res)
      const hash = await hashPassword(candidate, Buffer.from(account.salt, 'hex'))
      if (!hash) return busyResponse(res)
      if (!timingSafeEqual(hash, Buffer.from(account.passwordHash, 'hex'))) return rejectSignIn(res)
      return issueSession(req, res, account)
    },
    signOut(req, res) {
      sessions.delete(readToken(req))
      return res.clearCookie(cookieName, cookie).json({ signedOut: true })
    },
  }
}
