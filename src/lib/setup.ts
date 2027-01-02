/** What setup_progress in the database reports. */
export interface SetupFacts {
  finished_at: string | null
  skipped: string[]
  address: boolean
  phone: boolean
  year: boolean
  sections: number
  no_subjects: string[]
  teachers: number
  no_class_teacher: string[]
  students: number
  no_section: number
  periods: number
  no_lessons: string[]
  no_fees: string[]
  holidays: number
  backup: boolean
  logo: boolean
  internet: boolean
  whatsapp: boolean
  online_payments: boolean
  cloud: boolean
}

export interface Step {
  key: string
  title: string
  why: string
  href: string
  /** A school can do without it. */
  skippable: boolean
  state: 'done' | 'skipped' | 'open'
  /** What is still missing, once the step has been started. */
  left: string | null
}

const NAMED = 3
/** "Class 1, Class 2, Class 3 and 4 more". */
export const nameSome = (names: string[]) =>
  names.length > NAMED ? `${names.slice(0, NAMED).join(', ')} and ${names.length - NAMED} more` : names.join(', ')

/** Everything the portal needs, in the order in which one step builds on another. */
export function setupSteps(facts: SetupFacts): Step[] {
  const step = (key: string, title: string, why: string, href: string, done: boolean, { left = null, skippable = false }: { left?: string | null; skippable?: boolean } = {}): Step =>
    ({ key, title, why, href, skippable, state: done ? 'done' : skippable && facts.skipped.includes(key) ? 'skipped' : 'open', left: done ? null : left })
  const { sections } = facts
  return [
    step('details', 'School details', 'The address and phone number stand on receipts, certificates and the website.', '/admin/website/details', facts.address && facts.phone,
      { left: facts.address ? 'The phone number is missing' : facts.phone ? 'The address is missing' : null }),
    step('year', 'School year', 'Fees, exams and report cards belong to a school year.', '/admin/classes/years', facts.year),
    step('sections', 'Classes and sections', 'Students, attendance and the timetable need sections, such as Class 1 A.', '/admin/classes', sections > 0),
    step('subjects', 'Subjects', 'Exams, homework and the timetable need the subjects of each class.', '/admin/classes', sections > 0 && !facts.no_subjects.length,
      { left: sections ? `No subjects yet: ${nameSome(facts.no_subjects)}` : null }),
    step('teachers', 'Teachers', 'Teachers sign in with their own account to mark attendance and enter marks.', facts.teachers ? '/admin/staff' : '/admin/staff/new', facts.teachers > 0),
    step('class_teachers', 'Class teachers', 'The class teacher takes the attendance of a section.', '/admin/classes', sections > 0 && !facts.no_class_teacher.length,
      { left: sections && facts.teachers ? `No class teacher yet: ${nameSome(facts.no_class_teacher)}` : null }),
    step('students', 'Students', 'Add them one at a time, or bring in the whole list from Excel.', facts.no_section ? '/admin/students?place=%7Cnone' : '/admin/students/import', facts.students > 0 && !facts.no_section,
      { left: facts.no_section ? `${facts.no_section === 1 ? '1 student has' : `${facts.no_section} students have`} no section` : null }),
    step('periods', 'School timings', 'The summer and winter hours and the times of the periods. The timetable needs them.', '/admin/settings/timings', facts.periods > 0, { skippable: true }),
    step('timetable', 'Timetable', 'Shows everyone their lessons, and finds substitutes when a teacher is away.', '/timetable', sections > 0 && !facts.no_lessons.length,
      { skippable: true, left: sections && facts.periods ? `No lessons yet: ${nameSome(facts.no_lessons)}` : null }),
    step('fees', 'Fee amounts', 'Bills are made from what each class pays.', '/fees/structure', facts.year && sections > 0 && !facts.no_fees.length,
      { skippable: true, left: facts.year && sections ? `No fees yet: ${nameSome(facts.no_fees)}` : null }),
    step('holidays', 'Holiday list', 'On holidays nobody is asked for attendance, and leave does not count.', '/holidays', facts.holidays > 0, { skippable: true }),
    step('backup', 'First backup', 'Shows that the school’s records can be saved.', '/admin/settings/backups', facts.backup),
  ]
}

export function setupSummary(steps: Step[]) {
  const settled = steps.filter(({ state }) => state !== 'open').length
  return { settled, total: steps.length, next: steps.find(({ state }) => state === 'open') ?? null }
}

/** Good to have, but the portal works without them. */
export const setupExtras = (facts: SetupFacts) => [
  { title: 'School logo', why: 'On the website, receipts, certificates and ID cards.', href: '/admin/website/details', on: facts.logo },
  { title: 'Internet access', why: 'Lets parents and staff in from outside the school.', href: '/admin/settings/internet', on: facts.internet },
  { title: 'Backups in the cloud', why: 'Keeps the records when the school’s PC is lost.', href: '/admin/settings/backups', on: facts.cloud },
  { title: 'WhatsApp messages', why: 'Tells parents about absence and overdue fees, and sends notices.', href: '/attendance/messages', on: facts.whatsapp },
  { title: 'Online payments', why: 'Parents pay fees from home.', href: '/fees/online', on: facts.online_payments },
]
