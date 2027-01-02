import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchFilter } from './search.ts'
import { checkImport, decodeCsv, parseCsv, parseDay, readImport, TEMPLATE, type ImportCheck } from './student-import.ts'
import { nextNumber, type ClassOption } from './students.ts'

const now = new Date('2026-12-30T06:00:00Z')
const classes: ClassOption[] = [
  { id: 'c1', name: 'Class 1', sections: [{ id: 's1a', section_name: 'A', capacity: null, students: 0 }] },
  { id: 'c10', name: 'Class 10', sections: [] },
  { id: 'lkg', name: 'LKG', sections: [] },
]
const run = (text: string, known = { existing: [] as string[], rolls: [] as string[] }): ImportCheck => {
  const file = readImport(text)
  return 'body' in file ? checkImport(file, classes, known, now) : file
}

test('CSV cells, quotes, line breaks and separators', () => {
  assert.deepEqual(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n\r\ne;f,\n').map(({ cells }) => cells), [['a', 'b, "c"\nd'], ['e;f', '']])
  assert.deepEqual(parseCsv('a;b\n1;2').map(({ line, cells }) => [line, ...cells]), [[1, 'a', 'b'], [2, '1', '2']])
  assert.deepEqual(parseCsv('a\tb')[0].cells, ['a', 'b'])
  assert.deepEqual(parseCsv('x\n\n\ny').map(({ line }) => line), [1, 4])
  assert.equal(decodeCsv(new Uint8Array([0x52, 0xe9])), 'Ré')
  assert.equal(decodeCsv(new TextEncoder().encode('ꯃꯤ')), 'ꯃꯤ')
})

test('dates are read day first', () => {
  for (const [text, expected] of [
    ['04-05-2019', '2019-05-04'], ['4/5/2019', '2019-05-04'], ['4.5.19', '2019-05-04'], ['04-May-19', '2019-05-04'], ['4 May, 2019', '2019-05-04'],
    ['1-1-98', '1998-01-01'], ['2019-05-04', '2019-05-04'], ['05/13/2019', null], ['31-02-2019', null], ['43589', null], ['4 Foo 2019', null],
  ] as const) assert.equal(parseDay(text, now), expected, text)
})

test('the template imports as it is', () => {
  const result = run(TEMPLATE)
  assert.deepEqual([result.error, result.problems, result.ignored], [undefined, [], []])
  assert.deepEqual([result.rows[0].section_id, result.rows[0].dob, result.rows[0].blood_group], ['s1a', '2019-05-04', 'O+'])
})

test('common headings, classes and values are understood', () => {
  const result = run("Adm. No,Student's Name,STD,Sex,Father's Name,Mobile No.,Blood Grp,House\n7,A B,X,m,P,9876543210,b +ve,Red\n8,C D,1st,Girl,,,,\n9,E,lkg,,,,,")
  assert.deepEqual(result.problems, [])
  assert.deepEqual(result.rows.map(({ class_id, gender }) => [class_id, gender]), [['c10', 'Male'], ['c1', 'Female'], ['lkg', null]])
  assert.equal(result.rows[0].blood_group, 'B+')
  assert.deepEqual(result.ignored, ['House'])
})

test('problems name their row and nothing doubtful is kept', () => {
  const result = run('Admission no,Name,Class,Section,Roll no,Phone,DOB\n1,A,1,A,5,,\n1,B,1,,,,\n2,C,13,,,,\n3,D,1,Z,,,\n4,E,1,A,5,,\n5,F,1,A,6,9.87E+09,\n6,,1,,,,05/13/2019', { existing: [], rolls: ['s1a 9'] })
  assert.deepEqual(result.problems.map(({ line }) => line), [3, 4, 5, 6, 7, 8, 8])
  assert.equal(result.rows.length, 1)
  assert.ok(run('Admission no,Name,Class,Section,Roll no\n1,A,1,A,9', { existing: [], rolls: ['s1a 9'] }).problems[0].text.includes('already in the portal'))
})

test('students already in the portal are left alone', () => {
  const result = run('Admission no,Name,Class\nAb1,A,1\n2,B,1', { existing: ['ab1'], rolls: [] })
  assert.deepEqual([result.skipped, result.rows.length, result.problems.length], [1, 1, 0])
})

test('files that cannot be used say why', () => {
  assert.match(run('').error!, /empty/)
  assert.match(run('Name,Class\nA,1').error!, /Admission no/)
  assert.match(run('Admission no,Name,Class').error!, /no students/)
  assert.match(run('Admission no,Name,Class,Phone,Mobile\n1,A,1,,').error!, /Two columns/)
})

test('admission numbers count up and searches are safe', () => {
  assert.deepEqual(['1042', 'SCH/2026/009', 'A99', 'none'].map(nextNumber), ['1043', 'SCH/2026/010', 'A100', null])
  assert.equal(searchFilter(['a', 'b'], ' x,y) '), 'a.ilike.%x y%,b.ilike.%x y%')
  assert.equal(searchFilter(['a'], '%('), null)
  assert.equal(searchFilter(['a'], 'pay_123'), 'a.ilike.%pay_123%')
})
