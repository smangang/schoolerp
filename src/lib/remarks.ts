export const MAX_BODY = 1000

/** A remark as sent by the form. `readers` has to be chosen, so that nothing is shared or kept back by accident. */
export function checkRemark(form: FormData): { body: string; shared: boolean } | { error: string } {
  const value = form.get('body'), readers = form.get('readers')
  const body = typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  if (!body) return { error: 'Write the remark.' }
  if (body.length > MAX_BODY) return { error: 'Shorten the remark to 1,000 letters.' }
  if (readers !== 'school' && readers !== 'family') return { error: 'Choose who can read it.' }
  return { body, shared: readers === 'family' }
}
