import { mobileDigits, mobileEmail } from './sign-in.ts'

export interface ClassParent { id: string; full_name: string; email: string; signed_in: boolean; children: string[] }
/** One student as the class_parents function returns them. */
export interface ClassStudent { id: string; full_name: string; guardian_name: string | null; guardian_phone: string | null; accounts: ClassParent[] }

type Named = Pick<ClassStudent, 'id' | 'full_name'>
export interface NewAccount { mobile: string; name: string; students: Named[] }
export interface AccountPlan {
  make: NewAccount[]
  /** The number already has an account in the same name, made for a brother or sister. */
  join: { account: string; name: string; student: Named }[]
  /** Someone has to look at these first. */
  check: { student: Named; reason: string }[]
}

const sameName = (a: string, b: string) => {
  const plain = (name: string) => name.toLowerCase().replace(/[.\s]+/g, ' ').trim()
  return plain(a) === plain(b)
}

/** The sign-in names of everyone who has no parent account yet. */
export const wantedEmails = (students: ClassStudent[]): string[] =>
  [...new Set(students.flatMap(({ accounts, guardian_phone }) => {
    const mobile = accounts.length ? null : mobileDigits(guardian_phone ?? '')
    return mobile ? [mobileEmail(mobile)] : []
  }))]

/**
 * One account for each mobile number. A number shared under different names is never guessed at,
 * because a wrong guess would show a child to a stranger.
 */
export function planAccounts(students: ClassStudent[], existing: { id: string; full_name: string; email: string }[]): AccountPlan {
  const plan: AccountPlan = { make: [], join: [], check: [] }
  const taken = new Map(existing.map((parent) => [parent.email, parent]))
  const groups = new Map<string, { name: string; student: Named }[]>()
  for (const { id, full_name, guardian_name, guardian_phone, accounts } of students) {
    if (accounts.length) continue
    const student = { id, full_name }, name = guardian_name?.trim(), mobile = mobileDigits(guardian_phone ?? '')
    if (!guardian_phone?.trim()) plan.check.push({ student, reason: 'No mobile number' })
    else if (!mobile) plan.check.push({ student, reason: `${guardian_phone} is not a whole mobile number` })
    else if (!name) plan.check.push({ student, reason: 'No parent’s name' })
    else groups.set(mobile, [...(groups.get(mobile) ?? []), { name, student }])
  }
  for (const [mobile, group] of groups) {
    const parent = taken.get(mobileEmail(mobile))
    if (parent) {
      for (const { name, student } of group) {
        if (sameName(name, parent.full_name)) plan.join.push({ account: parent.id, name: parent.full_name, student })
        else plan.check.push({ student, reason: `${mobile} already belongs to ${parent.full_name}, not ${name}` })
      }
    } else if (group.every(({ name }) => sameName(name, group[0].name))) {
      plan.make.push({ mobile, name: group[0].name, students: group.map(({ student }) => student) })
    } else {
      for (const { name, student } of group) plan.check.push({ student, reason: `${mobile} is given for ${name} and for ${group.find((other) => !sameName(other.name, name))!.name}` })
    }
  }
  return plan
}

/** Parents of a section who never used the slip they were given, each once. */
export const notSignedIn = (students: ClassStudent[]): ClassParent[] =>
  [...new Map(students.flatMap(({ accounts }) => accounts).filter(({ signed_in }) => !signed_in).map((parent) => [parent.id, parent])).values()]

/** Runs `work` for every item, `width` at a time, keeping the order. */
export async function inTurns<T, R>(items: T[], width: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await work(items[i])
    }
  }))
  return results
}
