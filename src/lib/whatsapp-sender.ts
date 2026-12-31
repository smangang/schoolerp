import 'server-only'
import { createHmac } from 'node:crypto'
import { formatDate } from './dates'
import { openSecret } from './secret-box'
import { createServiceClient } from './supabase/server'
import { readRefusal, sendTemplate, whatsAppNumber, WhatsAppRefusal, type WhatsAppKeys } from './whatsapp'

interface Saved { school_name: string; whatsapp_token: string | null; whatsapp_phone_id: string | null; whatsapp_account_id: string | null; whatsapp_app_secret: string | null; whatsapp_error: string | null }

/** The school's WhatsApp access, or null when none is saved or this PC cannot open it. Never send this to a browser. */
export async function getWhatsAppKeys(): Promise<(WhatsAppKeys & { appSecret: string | null; school: string; error: string | null }) | null> {
  const { data, error } = await createServiceClient().from('system_settings')
    .select('school_name, whatsapp_token, whatsapp_phone_id, whatsapp_account_id, whatsapp_app_secret, whatsapp_error').maybeSingle<Saved>()
  if (error) throw new Error(`Reading the WhatsApp settings failed: ${error.message}`)
  const token = data?.whatsapp_token && openSecret(data.whatsapp_token)
  if (!token || !data.whatsapp_phone_id || !data.whatsapp_account_id) return null
  return { token, phoneId: data.whatsapp_phone_id, accountId: data.whatsapp_account_id, appSecret: data.whatsapp_app_secret && openSecret(data.whatsapp_app_secret), school: data.school_name, error: data.whatsapp_error }
}

/** Meta shows this to prove that it calls for this school. Always the same on one PC, so it need not be stored. */
export const verifyToken = () => createHmac('sha256', process.env.SETTINGS_ENCRYPTION_KEY ?? '').update('whatsapp verify token').digest('hex').slice(0, 32)

interface Job { id: string; student: string; class_name: string; day: string; phones: string[] }

/** Sends every message that is due. Runs once a minute. */
export async function sendWhatsApp(): Promise<void> {
  const service = createServiceClient()
  const change = async (table: 'outbound_queue' | 'system_settings', id: string | null, values: object) => {
    const query = service.from(table).update(values)
    const { error } = await (id ? query.eq('id', id) : query.not('id', 'is', null))
    if (error) throw new Error(`Recording a message failed: ${error.message}`)
  }
  const later = (minutes: number) => ({ claimed_at: null, next_try_at: new Date(Date.now() + minutes * 60_000).toISOString() })

  for (;;) {
    const { data, error } = await service.rpc('claim_whatsapp')
    if (error) throw new Error(error.message)
    const jobs = data as Job[]
    if (!jobs.length) return
    const keys = await getWhatsAppKeys()
    let known = keys?.error ?? null
    let stop = keys ? null : 'The saved access token cannot be opened on this PC. Enter it again.'
    let wait = 10
    for (const job of jobs) {
      if (stop || !keys) {
        await change('outbound_queue', job.id, later(wait))
        continue
      }
      const to = whatsAppNumber(job.phones)
      if (!to) {
        await change('outbound_queue', job.id, { status: 'Failed', claimed_at: null, error: 'No mobile number on the student’s record' })
        continue
      }
      let message_id: string
      try {
        message_id = await sendTemplate(keys, to, [keys.school, job.student, job.class_name, formatDate(job.day)])
      } catch (problem) {
        if (!(problem instanceof WhatsAppRefusal)) {
          console.error('Sending a WhatsApp message failed:', problem instanceof Error ? problem.message : problem)
          stop = 'Meta did not answer. Check the internet connection of the server PC.'
          wait = 1
          await change('outbound_queue', job.id, later(wait))
          continue
        }
        const { kind, text } = readRefusal(problem)
        if (kind === 'recipient') await change('outbound_queue', job.id, { status: 'Failed', claimed_at: null, recipient: to, error: text })
        else await change('outbound_queue', job.id, { ...later(kind === 'later' ? 5 : 10), error: text })
        if (kind === 'account') stop = text
        continue
      }
      await change('outbound_queue', job.id, { status: 'Sent', claimed_at: null, recipient: to, message_id, sent_at: new Date().toISOString(), error: null })
      if (known) await change('system_settings', null, { whatsapp_error: null })
      known = null
    }
    if (stop) {
      if (stop !== known) await change('system_settings', null, { whatsapp_error: stop })
      return
    }
  }
}
