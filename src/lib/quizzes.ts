export const MAX_QUESTIONS = 50
export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 5
/** How often one student can answer the same quiz. finish_quiz has the same limit. */
export const MAX_TRIES = 20

/** `answer` is the right option, counted from 0. */
export interface Question { text: string; options: string[]; answer: number; why: string }
/** What a student gets to see before finishing. */
export type AskedQuestion = Pick<Question, 'text' | 'options'>

const tidy = (value: unknown) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '')
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** The tidied quiz, or the first thing to correct. The arguments come from a browser, so they can be anything. */
export function checkQuiz(title: unknown, questions: unknown): { title: string; questions: Question[] } | { error: string } {
  const name = tidy(title).replace(/\s+/g, ' ')
  if (!name || name.length > 120) return { error: 'Enter a title, up to 120 letters.' }
  if (!Array.isArray(questions) || !questions.length) return { error: 'Add a question.' }
  if (questions.length > MAX_QUESTIONS) return { error: `A quiz has up to ${MAX_QUESTIONS} questions.` }
  const checked: Question[] = []
  for (const [i, row] of questions.entries()) {
    const nth = `Question ${i + 1}`
    if (!isObject(row) || !Array.isArray(row.options)) return { error: `${nth} is not complete.` }
    const text = tidy(row.text), why = tidy(row.why), options = row.options.map(tidy), answer = row.answer
    if (!text) return { error: `${nth} has no text.` }
    if (text.length > 500) return { error: `${nth} is longer than 500 letters.` }
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) return { error: `${nth} needs ${MIN_OPTIONS} to ${MAX_OPTIONS} answers.` }
    if (options.some((option) => !option)) return { error: `${nth} has an empty answer. Fill it in or remove it.` }
    if (options.some((option) => option.length > 200)) return { error: `${nth} has an answer longer than 200 letters.` }
    if (new Set(options).size < options.length) return { error: `${nth} has the same answer twice.` }
    if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return { error: `Mark the right answer of question ${i + 1}.` }
    if (why.length > 500) return { error: `The explanation of question ${i + 1} is longer than 500 letters.` }
    checked.push({ text, options, answer, why })
  }
  return { title: name, questions: checked }
}

export type Answers = (number | null)[]
export interface Sent { attempt: string; version: number; answers: Answers }

const isAnswers = (value: unknown): value is Answers =>
  Array.isArray(value) && value.length <= MAX_QUESTIONS && value.every((one) => one === null || (Number.isInteger(one) && one >= 0 && one < MAX_OPTIONS))

/** Reads what a phone kept or sent. Null when it is damaged. */
export function readSent(value: unknown): Sent | null {
  if (!isObject(value) || typeof value.attempt !== 'string' || !Number.isInteger(value.version) || !isAnswers(value.answers)) return null
  return { attempt: value.attempt, version: value.version as number, answers: value.answers }
}

/** What a phone keeps of a quiz until its answers have reached the school. */
export interface Kept extends Sent { title: string; finished: boolean }

const PREFIX = 'quiz'
export const keptKey = (student: string, quiz: string) => `${PREFIX} ${student} ${quiz}`
export const quizOfKey = (key: string, student: string) => (key.startsWith(`${PREFIX} ${student} `) ? key.split(' ')[2] : null)

export function readKept(text: string | null): Kept | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    const sent = readSent(value)
    return sent && isObject(value) ? { ...sent, title: tidy(value.title), finished: value.finished === true } : null
  } catch {
    return null
  }
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
