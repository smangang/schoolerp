// Keeps cloudflared matching system_settings and reports back the public URL.
// The database is the source of truth: this process can restart at any time.
import { spawn } from 'node:child_process'
import { timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { desiredTunnel, explainFailure, findQuickTunnelUrl, openSecret, retryDelay, sameTunnel } from './lib.mjs'

const { POSTGREST_URL, TUNNEL_CONTROLLER_JWT, TUNNEL_CONTROLLER_SECRET, SETTINGS_ENCRYPTION_KEY, ORIGIN_URL } =
  process.env
const POLL_MS = 2000
const START_GRACE_MS = 30_000
// A quick tunnel that has been cut off this long has usually expired at Cloudflare.
const QUICK_TUNNEL_EXPIRY_MS = 5 * 60_000
const METRICS = '127.0.0.1:20241'

/** @type {null | {mode: string, sealedToken: string | null, child: any, url: string | null, startedAt: number, readyAt: number | null, connected: boolean, output: string[]}} */
let tunnel = null
let failures = 0
let retryAt = 0
let lastError = null

const log = (message) => console.log(`${new Date().toISOString()} ${message}`)

async function database(path, init = {}) {
  const response = await fetch(`${POSTGREST_URL}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${TUNNEL_CONTROLLER_JWT}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Database said ${response.status}: ${await response.text()}`)
  return response.status === 204 ? null : response.json()
}

const COLUMNS =
  'online_access_enabled,tunnel_mode,custom_domain,cloudflare_tunnel_token,active_public_url,tunnel_status,tunnel_error'

function start(wanted) {
  const args = ['tunnel', '--no-autoupdate', '--metrics', METRICS]
  const env = { PATH: process.env.PATH, HOME: '/tmp' }
  if (wanted.mode === 'NAMED_TUNNEL') {
    args.push('run')
    // Passed as an environment variable so the token never appears in process lists.
    env.TUNNEL_TOKEN = openSecret(wanted.sealedToken, SETTINGS_ENCRYPTION_KEY)
  } else {
    args.push('--url', ORIGIN_URL)
  }
  log(`Starting cloudflared (${wanted.mode})`)
  const child = spawn('cloudflared', args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
  const started = { ...wanted, child, url: null, startedAt: Date.now(), readyAt: null, connected: false, output: [] }
  tunnel = started

  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => {
      console.log(line)
      started.output = [...started.output.slice(-19), line]
      if (wanted.mode === 'QUICK_TUNNEL') started.url ??= findQuickTunnelUrl(line)
    })
  }
  const ended = (reason) => {
    if (tunnel !== started) return
    tunnel = null
    failures += 1
    retryAt = Date.now() + retryDelay(failures) * 1000
    lastError = explainFailure(started.output.join('\n'), wanted.mode)
    log(`cloudflared stopped (${reason}). Trying again in ${retryDelay(failures)}s`)
  }
  child.on('error', (error) => ended(error.message))
  child.on('close', (code) => ended(`exit code ${code}`))
}

async function stop() {
  if (!tunnel) return
  const { child } = tunnel
  tunnel = null
  log('Stopping cloudflared')
  if (child.exitCode !== null || child.signalCode !== null) return
  await new Promise((resolve) => {
    const force = setTimeout(() => child.kill('SIGKILL'), 5000)
    child.once('close', () => {
      clearTimeout(force)
      resolve()
    })
    child.kill('SIGTERM')
  })
}

async function checkConnection() {
  if (!tunnel) return
  const checked = tunnel
  try {
    const response = await fetch(`http://${METRICS}/ready`, { signal: AbortSignal.timeout(1500) })
    checked.connected = response.ok
  } catch {
    checked.connected = false
  }
  if (checked.connected) {
    checked.readyAt = Date.now()
    failures = 0
    lastError = null
  }
}

function report(settings) {
  const url =
    settings.tunnel_mode === 'NAMED_TUNNEL' ? `https://${settings.custom_domain}` : (tunnel?.url ?? null)
  if (!settings.online_access_enabled) {
    return { tunnel_status: 'PAUSED_BY_ADMIN', active_public_url: tunnel ? url : null, tunnel_error: null }
  }
  if (tunnel?.connected && url) return { tunnel_status: 'ONLINE', active_public_url: url, tunnel_error: null }
  const starting = tunnel && !tunnel.readyAt && Date.now() - tunnel.startedAt < START_GRACE_MS && failures === 0
  if (starting) return { tunnel_status: 'STARTING', active_public_url: null, tunnel_error: null }
  return {
    tunnel_status: 'OFFLINE',
    active_public_url: tunnel?.readyAt ? url : null,
    tunnel_error: lastError ?? explainFailure(tunnel?.output.join('\n') ?? '', settings.tunnel_mode),
  }
}

async function reconcile(restart) {
  const [settings] = await database(`system_settings?select=${COLUMNS}`)
  if (!settings) throw new Error('system_settings is empty')

  const wanted = desiredTunnel(settings, tunnel)
  const expired =
    tunnel?.mode === 'QUICK_TUNNEL' && Date.now() - (tunnel.readyAt ?? tunnel.startedAt) > QUICK_TUNNEL_EXPIRY_MS
  if (tunnel && (restart || expired || !sameTunnel(tunnel, wanted))) {
    await stop()
    failures = 0
    retryAt = 0
    lastError = null
  }
  if (restart) retryAt = 0
  if (wanted && !tunnel && settings.online_access_enabled && Date.now() >= retryAt) {
    try {
      start(wanted)
    } catch {
      failures += 1
      retryAt = Date.now() + retryDelay(failures) * 1000
      lastError = 'The saved tunnel token cannot be read on this PC. Paste it again.'
    }
  }
  await checkConnection()

  const next = report(settings)
  if (Object.entries(next).some(([key, value]) => settings[key] !== value)) {
    // Only applies if the admin has not changed anything since the read above.
    const domain = settings.custom_domain === null ? 'is.null' : `eq.${encodeURIComponent(settings.custom_domain)}`
    await database(
      `system_settings?online_access_enabled=is.${settings.online_access_enabled}` +
        `&tunnel_mode=eq.${settings.tunnel_mode}&custom_domain=${domain}`,
      { method: 'PATCH', body: JSON.stringify(next) },
    )
    log(`Status: ${next.tunnel_status} ${next.active_public_url ?? ''}`)
  }
}

// One reconcile at a time; a request that arrives during one runs right after it.
let restartRequested = false
let wake = () => {}
let shuttingDown = false
async function loop() {
  while (!shuttingDown) {
    const restart = restartRequested
    restartRequested = false
    try {
      await reconcile(restart)
    } catch (error) {
      if (restart) restartRequested = true
      log(`Could not sync: ${error.message}`)
    }
    if (shuttingDown) break
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, POLL_MS)
      wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })
  }
}

function authorized(request) {
  const given = Buffer.from(request.headers.authorization ?? '')
  const expected = Buffer.from(`Bearer ${TUNNEL_CONTROLLER_SECRET}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

createServer((request, response) => {
  const reply = (status, body) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  if (request.url === '/healthz') return reply(200, { ok: true })
  if (!authorized(request)) return reply(401, { error: 'Unauthorized' })
  if (request.method === 'POST' && (request.url === '/sync' || request.url === '/restart')) {
    if (request.url === '/restart') restartRequested = true
    wake()
    return reply(202, { ok: true })
  }
  return reply(404, { error: 'Not found' })
}).listen(4040, () => log('Tunnel controller ready'))

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    shuttingDown = true
    await stop()
    process.exit(0)
  })
}

loop()
