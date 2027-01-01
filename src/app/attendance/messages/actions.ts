'use server'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/admission-form'
import { createRateLimit } from '@/lib/rate-limit'
import { sealSecret } from '@/lib/secret-box'
import { getSession } from '@/lib/session'
import { createClient } from '@/lib/supabase/server'
import type { ActionOutcome } from '@/lib/use-action'
import { createTemplate, getTemplate, graph, readRefusal, sendTemplate, TEMPLATES, whatsAppNumber, WhatsAppRefusal, type MessageKind, type TemplateState } from '@/lib/whatsapp'
import { getWhatsAppKeys } from '@/lib/whatsapp-sender'

const REFUSED = { error: 'The change was not saved. Sign in again and retry.' }
const NO_KEYS = { error: 'Save the WhatsApp access first.' }
const STATUS_COLUMN: Record<MessageKind, string> = { absence: 'whatsapp_template_status', fees: 'whatsapp_fee_template_status', notice: 'whatsapp_notice_template_status' }
const isKind = (kind: unknown): kind is MessageKind => typeof kind === 'string' && Object.hasOwn(TEMPLATES, kind)
const mayTest = createRateLimit(5, 10 * 60_000)

async function isAdmin() {
  const session = await getSession()
  return session?.role === 'super_admin' && !session.mustChangePassword
}

async function save(changes: Record<string, unknown>, done: string): Promise<ActionOutcome> {
  // Row-level security lets only a super admin match the row.
  const { data, error } = await (await createClient()).from('system_settings').update(changes).not('id', 'is', null).select('id')
  if (error || !data.length) {
    if (error) console.error('Saving the WhatsApp settings failed:', error.message)
    return REFUSED
  }
  revalidatePath('/attendance', 'layout')
  revalidatePath('/fees', 'layout')
  revalidatePath('/messages', 'layout')
  return { done }
}

function explain(what: string, error: unknown): ActionOutcome {
  console.error(`${what} failed:`, error instanceof Error ? error.message : error)
  return { error: error instanceof WhatsAppRefusal ? readRefusal(error).text : 'Meta did not answer. Check the internet connection of the server PC and try again.' }
}

function describeTemplate(template: TemplateState): string {
  const cost = template.category === 'MARKETING' ? ' Meta counts it as marketing, which costs more for each message.' : ''
  if (template.status === 'APPROVED') return `Meta has approved the wording.${cost}`
  if (template.status === 'REJECTED') return `Meta did not approve the wording${template.rejected_reason && template.rejected_reason !== 'NONE' ? ` (${template.rejected_reason})` : ''}. Ask for another review in WhatsApp Manager.`
  if (template.status === 'PENDING') return 'Meta is still looking at the wording. This can take up to 24 hours.'
  return `Meta says that the wording is ${template.status.toLowerCase()}. Look in WhatsApp Manager.`
}

export async function saveAccess(form: FormData): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const text = (key: string) => String(form.get(key) ?? '').trim()
  const phoneId = text('phone_id'), accountId = text('account_id')
  if (!/^\d{5,25}$/.test(phoneId)) return { error: 'The phone number ID has only digits. It is not the phone number itself.' }
  if (!/^\d{5,25}$/.test(accountId)) return { error: 'The WhatsApp Business account ID has only digits.' }
  const before = await getWhatsAppKeys()
  const token = text('token') || before?.token
  if (!token || !/^\S{20,1000}$/.test(token)) return { error: 'Paste the whole access token.' }
  const keys = { token, phoneId, accountId }
  try {
    const { data } = await graph<{ data: { id: string; display_phone_number: string; verified_name?: string }[] }>(token, `/${accountId}/phone_numbers?fields=id,display_phone_number,verified_name&limit=100`)
    const number = data.find(({ id }) => id === phoneId)
    if (!number) return { error: 'This account has no number with that phone number ID. Copy both IDs again.' }
    const [absence, fees, notice] = await Promise.all([getTemplate(keys, 'absence'), getTemplate(keys, 'fees'), getTemplate(keys, 'notice')])
    return await save({
      whatsapp_phone_id: phoneId, whatsapp_account_id: accountId, whatsapp_token: sealSecret(token), whatsapp_error: null,
      whatsapp_number: [number.display_phone_number, number.verified_name].filter(Boolean).join(', ').slice(0, 200),
      whatsapp_template_status: absence?.status ?? null, whatsapp_fee_template_status: fees?.status ?? null, whatsapp_notice_template_status: notice?.status ?? null, ...(absence?.status !== 'APPROVED' && { whatsapp_enabled: false }),
    }, 'WhatsApp access saved.')
  } catch (error) {
    return explain('Trying the WhatsApp access', error)
  }
}

/** Sends a wording to Meta, or asks what became of it. */
export async function checkTemplate(kind: MessageKind): Promise<ActionOutcome> {
  if (!(await isAdmin()) || !isKind(kind)) return REFUSED
  const keys = await getWhatsAppKeys()
  if (!keys) return NO_KEYS
  try {
    const found = await getTemplate(keys, kind)
    const template = found ?? await createTemplate(keys, kind, keys.school)
    const saved = await save({ [STATUS_COLUMN[kind]]: template.status, ...(kind === 'absence' && template.status !== 'APPROVED' && { whatsapp_enabled: false }) }, '')
    if (saved.error) return saved
    const text = describeTemplate(template)
    if (template.status === 'APPROVED' || template.status === 'PENDING') return { done: found ? text : `Sent to Meta. ${text}` }
    return { error: text }
  } catch (error) {
    return explain('Checking the WhatsApp wording', error)
  }
}

export async function sendTest(kind: MessageKind, form: FormData): Promise<ActionOutcome> {
  const session = await getSession()
  if (!session || !(await isAdmin()) || !isKind(kind)) return REFUSED
  const to = whatsAppNumber([String(form.get('mobile') ?? '')])
  if (!to) return { error: 'Enter a whole mobile number.' }
  const keys = await getWhatsAppKeys()
  if (!keys) return NO_KEYS
  if (!mayTest(session.id)) return { error: 'That was 5 tests. Wait 10 minutes.' }
  try {
    await sendTemplate(keys, kind, to, [keys.school, ...TEMPLATES[kind].example])
    return { done: 'WhatsApp has taken the message. It should arrive within a minute.' }
  } catch (error) {
    return explain('Sending a WhatsApp test', error)
  }
}

export async function setWhatsApp(enabled: boolean): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  if (enabled && !(await getWhatsAppKeys())) return NO_KEYS
  return save(
    enabled ? { whatsapp_enabled: true, whatsapp_since: new Date().toISOString(), whatsapp_error: null } : { whatsapp_enabled: false },
    enabled ? 'On. Absences marked from now on are messaged.' : 'Off. No more messages go out.',
  )
}

export async function saveAppSecret(form: FormData): Promise<ActionOutcome> {
  if (!(await isAdmin())) return REFUSED
  const secret = String(form.get('app_secret') ?? '').trim()
  if (!/^[0-9a-f]{32}$/i.test(secret)) return { error: 'The app secret has 32 letters and digits. Copy it from the app’s basic settings.' }
  return save({ whatsapp_app_secret: sealSecret(secret) }, 'App secret saved.')
}

/** For a parent who asked for no messages. The office does this on the student's record. */
export async function setStudentMessages(student: string, on: boolean): Promise<ActionOutcome> {
  const session = await getSession()
  if (!(session?.role === 'super_admin' || session?.role === 'accountant') || session.mustChangePassword || !isUuid(student)) return REFUSED
  const { data, error } = await (await createClient()).from('students').update({ whatsapp_off: on !== true }).eq('id', student).select('id')
  if (error || !data.length) {
    if (error) console.error('Changing the messages of a student failed:', error.message)
    return REFUSED
  }
  revalidatePath(`/admin/students/${student}`)
  return { done: on ? 'The parent is messaged again.' : 'The parent gets no more messages.' }
}
