import assert from 'node:assert/strict'
import test from 'node:test'
import { inTurns, notSignedIn, planAccounts, wantedEmails, type ClassParent, type ClassStudent } from './class-accounts.ts'
import { mobileEmail } from './sign-in.ts'

const student = (id: string, guardian_name: string | null, guardian_phone: string | null, accounts: ClassParent[] = []): ClassStudent => ({ id, full_name: `Child ${id}`, guardian_name, guardian_phone, accounts })
const parent = (id: string, signed_in: boolean): ClassParent => ({ id, full_name: id, email: 'x', signed_in, children: [] })

test('brothers and sisters share one new account', () => {
  const plan = planAccounts([student('1', 'Mina Roy', '98765 43210'), student('2', 'MINA  ROY', '+91 9876543210'), student('3', 'Ram', '9876500000')], [])
  assert.deepEqual(plan.make.map(({ mobile, name, students }) => [mobile, name, students.length]), [['9876543210', 'Mina Roy', 2], ['9876500000', 'Ram', 1]])
  assert.equal(plan.check.length + plan.join.length, 0)
})

test('nothing is guessed when names or numbers are in doubt', () => {
  const plan = planAccounts([
    student('1', 'Mina', '9876543210'), student('2', 'Hari', '9876543210'), student('3', 'Ram', null), student('4', 'Ram', '98765'), student('5', ' ', '9876500001'),
    student('6', 'Other', '9876500002'), student('7', 'S. Devi', '9876500002'), student('8', 'Has one', '9876500003', [parent('p', true)]),
  ], [{ id: 'e', full_name: 'S Devi', email: mobileEmail('9876500002') }])
  assert.deepEqual(plan.make, [])
  assert.deepEqual(plan.join.map(({ account, student: { id } }) => [account, id]), [['e', '7']])
  assert.deepEqual(plan.check.map(({ student: { id } }) => id).sort(), ['1', '2', '3', '4', '5', '6'])
  assert.match(plan.check.find(({ student: { id } }) => id === '2')!.reason, /for Hari and for Mina/)
})

test('only students without an account are looked up', () => {
  assert.deepEqual(wantedEmails([student('1', 'A', '9876543210'), student('2', 'A', '09876543210'), student('3', 'B', '9876500000', [parent('p', true)]), student('4', 'C', null)]), [mobileEmail('9876543210')])
})

test('a parent of two is given one new slip', () => {
  const waiting = parent('p', false)
  assert.deepEqual(notSignedIn([student('1', 'A', null, [waiting, parent('q', true)]), student('2', 'A', null, [waiting])]).map(({ id }) => id), ['p'])
})

test('work runs a few at a time and keeps its order', async () => {
  let now = 0, most = 0
  const done = await inTurns([5, 1, 4, 2, 3], 2, async (n) => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, n)); now--; return n * 2 })
  assert.deepEqual(done, [10, 2, 8, 4, 6])
  assert.equal(most, 2)
  assert.deepEqual(await inTurns([], 4, async () => 1), [])
})
