import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beginsWords, findPages, group, hasDigits, MOST, paperNumber, phoneDigits, searchPages } from './quick-search.ts'
import { staffMenu } from './staff-menu.ts'

test('words are found from their beginning', () => {
  assert.ok(beginsWords('fee am', 'Fee amounts'))
  assert.ok(beginsWords('CLASS 5 a', 'Class 5 A'))
  assert.ok(!beginsWords('class 5 a', 'Class 5'))
  assert.ok(!beginsWords('ark', 'Marks'))
  assert.ok(!beginsWords(' - ', 'Marks'))
  assert.ok(beginsWords('कक्षा', 'कक्षा 5'))
})

test('receipt numbers are read as printed, shorter or bare', () => {
  for (const text of ['R00012', 'r12', 'R-12', 'r 12', '12', ' 00012 ']) assert.equal(paperNumber(text, 'R'), 12, text)
  for (const text of ['E00012', 'R0', 'R12a', '12345678', 'Ravi', '']) assert.equal(paperNumber(text, 'R'), null, text)
})

test('phone numbers are read with spaces and the code of the country', () => {
  for (const text of ['98765 43210', '+91 98765-43210', '09876543210', '919876543210']) assert.equal(phoneDigits(text), '9876543210', text)
  assert.equal(phoneDigits('43210'), '43210')
  assert.equal(phoneDigits('4321'), null)
  assert.equal(phoneDigits('S-43210'), null)
  assert.ok(hasDigits('+91 98765 43210', '543'))
  assert.ok(!hasDigits(null, '543'))
})

test('pages are found by name, by group and by other words', () => {
  const admin = searchPages(staffMenu('super_admin'), 'super_admin'), office = searchPages(staffMenu('accountant'), 'accountant')
  assert.equal(findPages(admin, 'salary')[0].href, '/payroll')
  assert.equal(findPages(admin, 'expenses')[0].href, '/fees/expenses')
  assert.equal(findPages(admin, 'staff')[0].title, 'Staff records')
  assert.ok(findPages(admin, 'fees').length > MOST)
  assert.deepEqual(findPages(office, 'salary'), [])
  assert.ok(!office.some(({ href }) => href.startsWith('/staff') || href.startsWith('/admin/staff') || href.startsWith('/admin/settings')))
  assert.equal(new Set(admin.map(({ href }) => href)).size, admin.length)
})

test('a long group is cut and says so', () => {
  const hits = Array.from({ length: MOST + 1 }, (_, i) => ({ title: String(i), href: '/' }))
  assert.equal(group('x', hits).hits.length, MOST)
  assert.ok(group('x', hits).cut)
  assert.ok(!group('x', hits.slice(1)).cut)
})
