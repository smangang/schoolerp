import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { currentLink, staffMenu } from './staff-menu.ts'

const ROLES = ['super_admin', 'accountant', 'hr', 'teacher'] as const
const hrefs = (role: (typeof ROLES)[number]) => staffMenu(role).flatMap((item) => ('links' in item ? item.links : [item])).map(({ href }) => href)

test('every link leads to a page, once', () => {
  for (const role of ROLES) {
    const all = hrefs(role)
    assert.equal(new Set(all).size, all.length, role)
    for (const href of all) assert.ok(existsSync(new URL(`../app${href}/page.tsx`, import.meta.url)), href)
  }
  assert.deepEqual(staffMenu('parent'), [])
})

test('a page is marked under the closest link only', () => {
  const at = (path: string) => currentLink(staffMenu('super_admin'), path)
  assert.equal(at('/fees'), '/fees')
  assert.equal(at('/fees/student/1'), '/fees')
  assert.equal(at('/fees/expenses/new'), '/fees/expenses')
  assert.equal(at('/timetable/cover'), '/timetable/cover')
  assert.equal(at('/timetable/section/1'), '/timetable')
  assert.equal(at('/admin/website/details'), '/admin/website/details')
  assert.equal(at('/admin/studentsx'), null)
})
