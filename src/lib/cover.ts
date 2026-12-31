export interface CoverLesson {
  section_id: string
  section: string
  period: number
  subject: string
  absent_id: string
  absent: string
  /** Away for half the day. Which half is not recorded. */
  half: boolean
  substitute_id: string | null
  substitute: string | null
}
export interface CoverTeacher {
  id: string
  full_name: string
  half: boolean
  /** The periods of their own lessons that day. */
  busy: number[]
  /** The sections they teach anyway. */
  sections: string[]
  /** Lessons taken for others in the 30 days before. */
  covers: number
}
/** The chosen teacher of each lesson, or an empty text. */
export type Picks = Record<string, string>

export const lessonKey = ({ section_id, period }: Pick<CoverLesson, 'section_id' | 'period'>) => `${section_id} ${period}`
export const savedPicks = (lessons: CoverLesson[]): Picks => Object.fromEntries(lessons.map((lesson) => [lessonKey(lesson), lesson.substitute_id ?? '']))

const taking = (teacher: string, lessons: CoverLesson[], picks: Picks) => lessons.filter((lesson) => picks[lessonKey(lesson)] === teacher)
/** Lessons of a teacher that day, with those taken for others. */
export const dayLoad = (teacher: CoverTeacher, lessons: CoverLesson[], picks: Picks) => teacher.busy.length + taking(teacher.id, lessons, picks).length

/** Who is free for a lesson, best first: here all day, knows the class, and has the least to do. */
export function candidates(lesson: CoverLesson, lessons: CoverLesson[], teachers: CoverTeacher[], picks: Picks): CoverTeacher[] {
  const rank = (teacher: CoverTeacher) => [Number(teacher.half), Number(!teacher.sections.includes(lesson.section_id)), dayLoad(teacher, lessons, picks), teacher.covers]
  return teachers
    .filter((teacher) => teacher.id !== lesson.absent_id && !teacher.busy.includes(lesson.period)
      && !taking(teacher.id, lessons, picks).some((other) => other.period === lesson.period && lessonKey(other) !== lessonKey(lesson)))
    .map((teacher) => ({ teacher, rank: rank(teacher) }))
    .sort((a, b) => a.rank.map((value, i) => value - b.rank[i]).find(Boolean) ?? a.teacher.full_name.localeCompare(b.teacher.full_name))
    .map(({ teacher }) => teacher)
}

/** Fills the empty lessons and keeps what was chosen. Lessons that few can take go first. Half days are left to a person. */
export function suggest(lessons: CoverLesson[], teachers: CoverTeacher[], picks: Picks): Picks {
  const next = { ...picks }
  const whole = teachers.filter(({ half }) => !half)
  let open = lessons.filter((lesson) => !lesson.half && !next[lessonKey(lesson)])
  while (open.length) {
    const [first] = open.map((lesson) => ({ lesson, free: candidates(lesson, lessons, whole, next) })).sort((a, b) => a.free.length - b.free.length)
    if (first.free.length) next[lessonKey(first.lesson)] = first.free[0].id
    open = open.filter((lesson) => lesson !== first.lesson)
  }
  return next
}

export const changedPicks = (lessons: CoverLesson[], picks: Picks) =>
  lessons.filter((lesson) => picks[lessonKey(lesson)] !== (lesson.substitute_id ?? '')).map((lesson) => ({ section: lesson.section_id, period: lesson.period, teacher: picks[lessonKey(lesson)] || null }))
