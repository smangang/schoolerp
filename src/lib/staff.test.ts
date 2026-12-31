import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseStaff, passwordFits, temporaryPassword } from './staff.ts'

test('temporary passwords are readable, long enough and never repeat', () => {
  const made = Array.from({ length: 500 }, temporaryPassword)
  for (const password of made) {
    assert.match(password, /^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/)
    assert.ok(passwordFits(password))
  }
  assert.equal(new Set(made).size, made.length)
})

test('password length counts bytes at the top end', () => {
  assert.equal(passwordFits('123456789'), false)
  assert.equal(passwordFits('a'.repeat(72)), true)
  assert.equal(passwordFits('ꯃ'.repeat(25)), false)
})

test('staff details are tidied or refused', () => {
  const parse = (changes: Record<string, string>) => {
    const form = new FormData()
    for (const [key, value] of Object.entries({ full_name: ' A B ', email: ' A@School.in ', phone: '', role: 'teacher', ...changes })) form.set(key, value)
    return parseStaff(form)
  }
  assert.deepEqual(parse({}), { value: { full_name: 'A B', email: 'a@school.in', phone: null, role: 'teacher' } })
  const cases: Record<string, string>[] = [{ full_name: '' }, { email: 'a@b' }, { phone: 'x' }, { role: 'parent' }, { role: 'student' }, { role: '' }]
  for (const bad of cases) assert.ok('error' in parse(bad), JSON.stringify(bad))
})
