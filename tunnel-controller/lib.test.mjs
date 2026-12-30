import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desiredTunnel, explainFailure, findQuickTunnelUrl, retryDelay } from './lib.mjs'

test('finds the assigned URL in the cloudflared banner', () => {
  const line = '2026-12-30T10:00:00Z INF |  https://calm-river-sings.trycloudflare.com                     |'
  assert.equal(findQuickTunnelUrl(line), 'https://calm-river-sings.trycloudflare.com')
})

test('does not mistake the API address in an error for the URL', () => {
  const line = 'failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": dial tcp: lookup failed'
  assert.equal(findQuickTunnelUrl(line), null)
})

const settings = { online_access_enabled: true, tunnel_mode: 'QUICK_TUNNEL', cloudflare_tunnel_token: null }
const running = { mode: 'QUICK_TUNNEL', sealedToken: null }

test('a paused server never starts a tunnel but keeps one that is up', () => {
  const paused = { ...settings, online_access_enabled: false }
  assert.equal(desiredTunnel(paused, null), null)
  assert.deepEqual(desiredTunnel(paused, running), running)
})

test('changing mode while paused drops the old tunnel', () => {
  const paused = { online_access_enabled: false, tunnel_mode: 'NAMED_TUNNEL', cloudflare_tunnel_token: 'v1:x' }
  assert.equal(desiredTunnel(paused, running), null)
})

test('failures are explained and retries slow down', () => {
  assert.match(explainFailure('Provided Tunnel token is not valid.', 'NAMED_TUNNEL'), /rejected the tunnel token/)
  assert.match(explainFailure('dial tcp: lookup api.trycloudflare.com: no such host', 'QUICK_TUNNEL'), /internet connection/)
  assert.deepEqual([1, 2, 3, 9].map(retryDelay), [5, 10, 20, 120])
})
