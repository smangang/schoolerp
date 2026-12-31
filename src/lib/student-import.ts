import { isDate, today } from './dates.ts'
import { BLOOD_GROUPS, checkStudent, type ClassOption, type StudentInput, type StudentText } from './students.ts'

export const MAX_ROWS = 3000
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024

/** Excel saves "CSV UTF-8" as UTF-8 and plain "CSV" in the Windows character set. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export interface CsvRow {
  /** Where the row starts in the file, as Excel numbers it when no cell has a line break. */
  line: number
  cells: string[]
}

/** Reads quoted cells, line breaks inside quotes, and commas, semicolons or tabs between cells. */
export function parseCsv(text: string): CsvRow[] {
  const input = text.replace(/^\uFEFF/, '')
  const firstLine = input.slice(0, input.search(/[\r\n]|$/))
  const separator = [',', ';', '\t'].reduce((best, mark) => (firstLine.split(mark).length > firstLine.split(best).length ? mark : best))
  const rows: CsvRow[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let number = 1
  const endRow = () => {
    cells.push(cell)
    if (cells.some((value) => value.trim())) rows.push({ line: number, cells })
    cells = []
    cell = ''
    number += 1
  }
  for (let i = 0; i < input.length; i++) {
    const char = input[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (input[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (char === '"' && !cell.trim()) { cell = ''; quoted = true }
    else if (char === separator) { cells.push(cell); cell = '' }
    else if (char === '\n' || char === '\r') { if (char === '\r' && input[i + 1] === '\n') i++; endRow() }
    else cell += char
  }
  if (cell || cells.length) endRow()
  return rows
}

type Column = keyof StudentText | 'class' | 'section'

/** Headings schools commonly use, compared without spaces, dots or capitals. The first is the template's. */
export const COLUMNS: { key: Column; heading: string; also: string[]; required?: boolean }[] = [
  { key: 'admission_no', heading: 'Admission no', also: ['admissionnumber', 'admno', 'admnno', 'admission', 'regno', 'registrationno', 'srno', 'scholarno', 'grno'], required: true },
  { key: 'full_name', heading: 'Name', also: ['studentname', 'nameofstudent', 'nameofthestudent', 'fullname', 'student', 'studentsname'], required: true },
  { key: 'class', heading: 'Class', also: ['classname', 'std', 'standard', 'grade'], required: true },
  { key: 'section', heading: 'Section', also: ['sec', 'div', 'division'] },
  { key: 'roll_no', heading: 'Roll no', also: ['rollnumber', 'roll'] },
  { key: 'dob', heading: 'Date of birth', also: ['dob', 'birthdate', 'dateofbirthddmmyyyy'] },
  { key: 'gender', heading: 'Gender', also: ['sex'] },
  { key: 'blood_group', heading: 'Blood group', also: ['bloodgrp', 'blood', 'bg'] },
  { key: 'guardian_name', heading: 'Parent name', also: ['guardianname', 'guardian', 'parent', 'parentsname', 'fathername', 'fathersname', 'nameoffather', 'parentguardian', 'parentguardianname'] },
  { key: 'guardian_phone', heading: 'Phone', also: ['phoneno', 'phonenumber', 'mobile', 'mobileno', 'mobilenumber', 'contact', 'contactno', 'contactnumber', 'parentphone', 'guardianphone', 'parentmobile'] },
  { key: 'guardian_email', heading: 'Email', also: ['emailid', 'emailaddress', 'parentemail', 'guardianemail'] },
  { key: 'address', heading: 'Address', also: ['homeaddress', 'residentialaddress'] },
]
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '')

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Day first, as written in India: 4/5/2019 is 4 May. Null when it cannot be a date. */
export function parseDay(text: string, now = new Date()): string | null {
  const value = text.trim()
  if (isDate(value)) return value
  const match = value.match(/^(\d{1,2})[-/. ]+(\d{1,2}|[a-z]{3,9})[-/., ]+(\d{4}|\d{2})$/i)
  if (!match) return null
  const month = /^\d/.test(match[2]) ? Number(match[2]) : MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()) + 1
  let year = Number(match[3])
  // Excel shortens years: 19 is 2019, and 98 is 1998.
  if (match[3].length === 2) year += year <= Number(today(now).slice(2, 4)) ? 2000 : 1900
  const day = `${year}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`
  return isDate(day) ? day : null
}

const ROMAN: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12' }
/** Makes "Class 5", "5", "V", "5th" and "Std 5" the same. */
function classKey(text: string): string {
  const key = plain(text).replace(/^(class|std|standard|grade)(?=.)/, '').replace(/^(\d+)(st|nd|rd|th)$/, '$1').replace(/^0+(?=\d)/, '')
  return ROMAN[key] ?? key
}

const GENDERS: Record<string, string> = { m: 'Male', male: 'Male', boy: 'Male', f: 'Female', female: 'Female', girl: 'Female', o: 'Other', other: 'Other', others: 'Other' }
const bloodGroup = (text: string) => {
  const value = text.toUpperCase().replace(/\s/g, '').replace(/\(?(\+VE|POSITIVE|POS)\)?$/, '+').replace(/\(?(-VE|NEGATIVE|NEG)\)?$/, '-').replace(/[−–]$/, '-')
  return (BLOOD_GROUPS as readonly string[]).includes(value) ? value : text
}

export interface ImportCheck {
  /** Something about the whole file. Nothing else is filled in. */
  error?: string
  problems: { line: number; name: string; text: string }[]
  /** Already in the portal by admission number, so left as they are. */
  skipped: number
  ignored: string[]
  rows: StudentInput[]
}

const none = (error: string): ImportCheck => ({ error, problems: [], skipped: 0, ignored: [], rows: [] })

/** Reads the headings and finds the admission numbers, which the caller then looks up. */
export function readImport(text: string) {
  const [head, ...body] = parseCsv(text)
  if (!head) return none('The file is empty.')
  const where = new Map<Column, number>()
  const ignored: string[] = []
  for (const [i, heading] of head.cells.entries()) {
    if (!heading.trim()) continue
    const column = COLUMNS.find(({ heading: main, also }) => [plain(main), ...also].includes(plain(heading)))
    if (column && where.has(column.key)) return none(`Two columns both look like “${column.heading}”. Rename or remove one of them.`)
    if (column) where.set(column.key, i)
    else ignored.push(heading.trim())
  }
  const missing = COLUMNS.filter(({ key, required }) => required && !where.has(key)).map(({ heading }) => heading)
  if (missing.length) return none(`The first row must have these headings: ${missing.join(', ')}. Use the template to see an example.`)
  if (!body.length) return none('The file has headings but no students.')
  if (body.length > MAX_ROWS) return none(`The file has more than ${MAX_ROWS} students. Split it into smaller files.`)
  const cell = (row: CsvRow, key: Column) => (where.has(key) ? row.cells[where.get(key)!] ?? '' : '').trim().replace(/[^\S\n]+/g, ' ')
  return { body, ignored, cell, numbers: body.map((row) => cell(row, 'admission_no')).filter(Boolean) }
}

export function checkImport(
  file: Exclude<ReturnType<typeof readImport>, ImportCheck>,
  classes: ClassOption[],
  known: { existing: string[]; rolls: string[] },
  now = new Date(),
): ImportCheck {
  const byKey = new Map(classes.map((option) => [classKey(option.name), option]))
  const existing = new Set(known.existing)
  const rolls = new Map<string, string>(known.rolls.map((key) => [key, 'a student already in the portal']))
  const seen = new Map<string, number>()
  const result: ImportCheck = { problems: [], skipped: 0, ignored: file.ignored, rows: [] }

  for (const row of file.body) {
    const at = (key: Column) => file.cell(row, key)
    const number = at('admission_no').toLowerCase()
    if (existing.has(number)) { result.skipped += 1; continue }
    const problems: string[] = []

    const dob = at('dob')
    const day = dob && parseDay(dob, now)
    if (day === null) problems.push(`“${dob}” is not a date. Write the day first, such as 04-05-2019.`)
    const checked = checkStudent({
      full_name: at('full_name'), admission_no: at('admission_no'), roll_no: at('roll_no'), dob: day ?? '',
      gender: GENDERS[plain(at('gender'))] ?? at('gender'), blood_group: bloodGroup(at('blood_group')),
      guardian_name: at('guardian_name'), guardian_phone: at('guardian_phone'), guardian_email: at('guardian_email'), address: at('address'),
    }, now)
    problems.push(...checked.problems)

    if (number && seen.has(number)) problems.push(`Admission number ${at('admission_no')} is also on row ${seen.get(number)}.`)
    else if (number) seen.set(number, row.line)

    const option = byKey.get(classKey(at('class')))
    const sectionName = at('section')
    const section = option?.sections.find(({ section_name }) => plain(section_name) === plain(sectionName))
    if (!at('class')) problems.push('Enter the class.')
    else if (!option) problems.push(`There is no class called “${at('class')}”.`)
    else if (sectionName && !section) problems.push(`${option.name} has no section “${sectionName}”.`)

    if (section && checked.value.roll_no) {
      const key = `${section.id} ${checked.value.roll_no}`
      if (rolls.has(key)) problems.push(`Roll number ${checked.value.roll_no} in ${option!.name} ${section.section_name} belongs to ${rolls.get(key)}.`)
      else rolls.set(key, `row ${row.line}`)
    }

    if (problems.length) result.problems.push(...problems.map((text) => ({ line: row.line, name: at('full_name'), text })))
    else result.rows.push({ ...checked.value, class_id: option!.id, section_id: section?.id ?? null })
  }
  return result
}

const quote = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)
/** With a byte-order mark, so Excel opens it as UTF-8. */
export const TEMPLATE = '\uFEFF' + [
  COLUMNS.map(({ heading }) => heading),
  ['1001', 'Example Student', '1', 'A', '1', '04-05-2019', 'Female', 'O+', 'Example Parent', '98765 43210', '', 'House name, Street, Town'],
].map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n'
