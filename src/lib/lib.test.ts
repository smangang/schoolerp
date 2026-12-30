import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openSecret } from '../../tunnel-controller/lib.mjs'
import { isExternalRequest, isLocalHost } from './network.ts'
import { sealSecret } from './secret-box.ts'
import { parseDomain, parseTunnelToken } from './tunnel-input.ts'

test('school network addresses are local', () => {
  for (const host of ['localhost:3000', '127.0.0.1:3000', '192.168.1.50:3000', '10.0.0.4', '172.20.1.1:3000', 'SCHOOL-PC:3000', 'school.local', '[::1]:3000']) {
    assert.equal(isExternalRequest(new Headers({ host })), false, host)
  }
})

test('everything else is external', () => {
  for (const host of ['calm-river.trycloudflare.com', 'portal.school.in', '172.32.0.1', '8.8.8.8', '192.168.1.50.evil.com', '10.0.0', '']) {
    assert.equal(isExternalRequest(new Headers({ host })), true, host)
  }
  assert.equal(isExternalRequest(new Headers()), true)
})

test('Cloudflare headers win over a local-looking host', () => {
  for (const name of ['cf-connecting-ip', 'cf-ray', 'cdn-loop']) {
    assert.equal(isExternalRequest(new Headers({ host: 'localhost:3000', [name]: 'x' })), true, name)
  }
})

test('extra LAN names can be configured', () => {
  assert.equal(isLocalHost('erp.school.lan', 'x, erp.school.lan'), true)
  assert.equal(isLocalHost('erp.school.lan', ''), false)
})

test('domains are cleaned up or refused', () => {
  assert.equal(parseDomain(' https://Portal.MySchool.in/login '), 'portal.myschool.in')
  for (const bad of ['', 'school', 'my school.in', '192.168.1.5', '-a.in']) assert.equal(parseDomain(bad), null, bad)
})

const token = Buffer.from(JSON.stringify({ a: 'account', t: 'tunnel', s: 'secret' })).toString('base64')

test('the token is found inside a pasted command', () => {
  assert.equal(parseTunnelToken(token), token)
  assert.equal(parseTunnelToken(`cloudflared.exe service install ${token}`), token)
  for (const bad of ['', 'hello', 'eyJhIjoxfQ==']) assert.equal(parseTunnelToken(bad), null, bad)
})

test('the controller can open what the portal seals', () => {
  const key = '0123456789abcdef'.repeat(4)
  const sealed = sealSecret(token, key)
  assert.ok(!sealed.includes(token))
  assert.equal(openSecret(sealed, key), token)
  assert.throws(() => openSecret(sealed, 'f'.repeat(64)))
})
