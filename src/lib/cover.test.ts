import assert from 'node:assert/strict'
import test from 'node:test'
import { candidates, changedPicks, savedPicks, suggest, type CoverLesson, type CoverTeacher } from './cover.ts'

const lesson = (section_id: string, period: number, more: Partial<CoverLesson> = {}): CoverLesson => ({ section_id, period, section: section_id, subject: 'Maths', absent_id: 'away', absent: 'Away', half: false, substitute_id: null, substitute: null, ...more })
const teacher = (id: string, more: Partial<CoverTeacher> = {}): CoverTeacher => ({ id, full_name: id, half: false, busy: [], sections: [], covers: 0, ...more })
const names = (list: CoverTeacher[]) => list.map(({ id }) => id).join()

test('the best substitute comes first', () => {
  const lessons = [lesson('1A', 1), lesson('1B', 1), lesson('1A', 2)]
  const teachers = [teacher('half', { half: true, sections: ['1A'] }), teacher('busy', { busy: [1] }), teacher('often', { covers: 4 }), teacher('b'), teacher('loaded', { busy: [3, 4] }), teacher('knows', { sections: ['1A'], busy: [2, 3, 4] })]
  assert.equal(names(candidates(lessons[0], lessons, teachers, {})), 'knows,b,often,loaded,half')
  // Taken by the other section at the same time, but still listed for the lesson it was chosen for.
  assert.equal(names(candidates(lessons[0], lessons, teachers, { '1B 1': 'b' })), 'knows,often,loaded,half')
  assert.ok(names(candidates(lessons[1], lessons, teachers, { '1B 1': 'b' })).includes('b'))
})

test('suggestions never clash and keep choices', () => {
  const lessons = [lesson('1A', 1), lesson('1B', 1), lesson('1C', 2, { substitute_id: 'x' }), lesson('1D', 3, { half: true }), lesson('1E', 4)]
  // a could take both, b only one of them.
  const teachers = [teacher('a', { sections: ['1A', '1B'], busy: [4] }), teacher('b', { busy: [4] }), teacher('x', { busy: [1, 4] }), teacher('h', { half: true })]
  const picks = suggest(lessons, teachers, savedPicks(lessons))
  assert.deepEqual([picks['1A 1'], picks['1B 1']].sort(), ['a', 'b'])
  assert.deepEqual([picks['1C 2'], picks['1D 3'], picks['1E 4']], ['x', '', ''])
  assert.deepEqual(changedPicks(lessons, { ...savedPicks(lessons), '1C 2': '', '1A 1': 'b' }), [{ section: '1A', period: 1, teacher: 'b' }, { section: '1C', period: 2, teacher: null }])
})
