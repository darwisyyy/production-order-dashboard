import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('the running backend reloads a saved password and revokes existing sessions', { timeout: 15_000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'production-orders-'))
  const envFile = join(directory, '.env')
  const original = 'initial-fixture-password'
  const replacement = 'replacement#fixture=password'
  writeFileSync(envFile, `MANAGER_PASSWORD="${original}"\n`)
  const env = { ...process.env, HOST: '127.0.0.1', PORT: '0', DB_PATH: ':memory:' }
  delete env.MANAGER_PASSWORD

  const entry = fileURLToPath(new URL('../server/index.js', import.meta.url))
  const server = spawn(process.execPath, [entry], { cwd: directory, env, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    unlinkSync(envFile)
    rmdirSync(directory)
  })

  const lines = createInterface({ input: server.stdout })
  let url
  for await (const line of lines) {
    if (line.startsWith('Production Orders listening at ')) {
      url = line.split(' ').at(-1)
      break
    }
  }
  assert.ok(url, 'Backend did not start')

  function signIn(password) {
    return fetch(url + '/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'manager', password }),
    })
  }

  const first = await signIn(original)
  assert.equal(first.status, 200)
  const Cookie = first.headers.get('set-cookie').split(';')[0]

  writeFileSync(envFile, 'MANAGER_PASSWORD=\n')
  assert.equal((await fetch(url + '/api/orders', { headers: { Cookie } })).status, 200)

  writeFileSync(envFile, `MANAGER_PASSWORD="${replacement}"\n`)
  assert.equal((await fetch(url + '/api/orders', { headers: { Cookie } })).status, 401)
  assert.equal((await signIn(original)).status, 401)
  assert.equal((await signIn(replacement)).status, 200)
})
