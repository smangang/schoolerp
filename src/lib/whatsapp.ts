import { mobileDigits } from './sign-in.ts'

const API = 'https://graph.facebook.com/v27.0'

export interface WhatsAppKeys { token: string; phoneId: string; accountId: string }

export type MessageKind = 'absence' | 'fees' | 'notice'
const LANGUAGE = 'en'

/** The wordings Meta approves. The example follows the school's name, which is always {{1}}. */
export const TEMPLATES: Record<MessageKind, { name: string; text: string; example: string[] }> = {
  absence: {
    name: 'student_absent',
    text: 'Attendance message from {{1}}: {{2}} of {{3}} was marked absent on {{4}}. If you did not expect this, please contact the school office.',
    example: ['Anita Devi', 'Class 5 A', '12 January 2027'],
  },
  fees: {
    name: 'fee_reminder',
    text: 'Fee reminder from {{1}}: {{2}} is overdue for {{3}} of {{4}}, unpaid since {{5}}. Please pay at the school office or on the parent portal. If you have already paid, please ignore this message.',
    example: ['₹1,500', 'Anita Devi', 'Class 5 A', '10 January 2027'],
  },
  notice: {
    name: 'school_notice',
    text: 'This is a notice from {{1}}: {{2}} This message was sent by the school office. If you have a question, please contact the office.',
    example: ['The school is closed on Monday, 18 January 2027, because of the elections. Classes go on as usual on Tuesday.'],
  },
}

/** WhatsApp refuses line breaks and long gaps inside a value. Only a notice may be long. */
const clean = (value: string, kind: MessageKind) => value.replace(/\s+/g, ' ').trim().slice(0, kind === 'notice' ? 600 : 200) || '-'
export const fillTemplate = (kind: MessageKind, values: string[]) => values.reduce((text, value, i) => text.replace(`{{${i + 1}}}`, () => clean(value, kind)), TEMPLATES[kind].text)

/** The first whole mobile number, with the country's code. Ten digits mean India. */
export function whatsAppNumber(phones: string[]): string | null {
  for (const phone of phones) {
    const digits = mobileDigits(phone)
    if (digits) return digits.length === 10 ? `91${digits}` : digits
  }
  return null
}

/** Meta said no. Any other error means that it could not be reached. */
export class WhatsAppRefusal extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

export async function graph<T>(token: string, path: string, body?: object): Promise<T> {
  const response = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  })
  const answer = await response.json().catch(() => null)
  if (response.ok && answer) return answer as T
  if (typeof answer?.error?.code !== 'number') throw new Error(`Meta answered ${response.status}`)
  throw new WhatsAppRefusal(answer.error.code, answer.error.error_data?.details ?? answer.error.message ?? `Meta answered ${response.status}`)
}

/** Sends one message and returns WhatsApp's name for it. */
export async function sendTemplate({ token, phoneId }: WhatsAppKeys, kind: MessageKind, to: string, values: string[]): Promise<string> {
  const { messages } = await graph<{ messages: { id: string }[] }>(token, `/${phoneId}/messages`, {
    messaging_product: 'whatsapp', recipient_type: 'individual', to: `+${to}`, type: 'template',
    template: {
      name: TEMPLATES[kind].name, language: { code: LANGUAGE },
      components: [{ type: 'body', parameters: values.map((value) => ({ type: 'text', text: clean(value, kind) })) }],
    },
  })
  return messages[0].id
}

export interface TemplateState { status: string; category: string; rejected_reason?: string }

export async function getTemplate({ token, accountId }: WhatsAppKeys, kind: MessageKind): Promise<TemplateState | null> {
  const wanted = TEMPLATES[kind].name
  const { data } = await graph<{ data: (TemplateState & { name: string; language: string })[] }>(token, `/${accountId}/message_templates?name=${wanted}&fields=name,language,status,category,rejected_reason&limit=100`)
  return data.find(({ name, language }) => name === wanted && language === LANGUAGE) ?? null
}

export const createTemplate = ({ token, accountId }: WhatsAppKeys, kind: MessageKind, school: string) =>
  graph<TemplateState>(token, `/${accountId}/message_templates`, {
    name: TEMPLATES[kind].name, language: LANGUAGE, category: 'UTILITY', parameter_format: 'POSITIONAL',
    components: [{ type: 'BODY', text: TEMPLATES[kind].text, example: { body_text: [[clean(school, kind), ...TEMPLATES[kind].example]] } }],
  })

// Errors -----------------------------------------------------------------------

/** Trouble with this one number. Trying again does not help. */
const RECIPIENT: Record<number, string> = {
  131026: 'This number is not on WhatsApp or cannot get the message',
  130403: 'This person has blocked the school’s number',
  131050: 'This person has stopped these messages',
  131021: 'This is the school’s own WhatsApp number',
  131030: 'A test account only sends to numbers added in Meta’s dashboard',
  130497: 'WhatsApp does not allow messages to this country',
  137000: 'This number has changed hands. Check it with the person',
}
const LATER = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131049, 131056, 131057, 131064, 133004])
/** Trouble that stops every message until someone puts it right. */
const ACCOUNT: Record<number, string> = {
  0: 'The access token is no longer valid. Save a new one.',
  190: 'The access token is no longer valid. Save a new one.',
  3: 'The access token may not send messages. Make one with the WhatsApp permissions.',
  10: 'The access token may not send messages. Make one with the WhatsApp permissions.',
  200: 'The access token may not send messages. Make one with the WhatsApp permissions.',
  368: 'Meta has restricted the school’s WhatsApp account. Look in WhatsApp Manager.',
  131031: 'Meta has restricted the school’s WhatsApp account. Look in WhatsApp Manager.',
  131042: 'Meta could not charge the school’s account. Check the payment method in WhatsApp Manager.',
  131045: 'The school’s number is not registered for WhatsApp. Finish that in WhatsApp Manager.',
  133010: 'The school’s number is not registered for WhatsApp. Finish that in WhatsApp Manager.',
  132001: 'Meta has not approved the wording, or it was deleted. Check the approval again.',
  132015: 'Meta has paused the wording because people reported it. Look in WhatsApp Manager.',
  132016: 'Meta has stopped the wording because people reported it. Look in WhatsApp Manager.',
}

export function readRefusal({ code, message }: Pick<WhatsAppRefusal, 'code' | 'message'>): { kind: 'recipient' | 'later' | 'wording' | 'account'; text: string } {
  if (RECIPIENT[code]) return { kind: 'recipient', text: RECIPIENT[code] }
  if (LATER.has(code)) return { kind: 'later', text: 'WhatsApp is busy or has reached a limit. The portal tries again.' }
  // Trouble with one wording leaves messages with the other one alone.
  return { kind: code >= 132000 && code < 133000 ? 'wording' : 'account', text: ACCOUNT[code] ?? `Meta refused: ${message} (${code})`.slice(0, 400) }
}

// Reports ----------------------------------------------------------------------

export interface Report { id: string; status: string; error: string | null }

/** What a notification from Meta says about messages sent earlier. */
export function readReports(body: string): Report[] {
  try {
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const statuses: any[] = (JSON.parse(body).entry ?? []).flatMap((entry: any) => (entry.changes ?? []).flatMap((change: any) => change.value?.statuses ?? []))
    return statuses.filter(({ id, status }) => typeof id === 'string' && ['delivered', 'read', 'failed'].includes(status))
      .map(({ id, status, errors }) => ({ id, status, error: status === 'failed' ? readRefusal({ code: errors?.[0]?.code ?? -1, message: errors?.[0]?.title ?? 'not delivered' }).text : null }))
  } catch {
    return []
  }
}

export interface MessageState { status: 'Queued' | 'Sent' | 'Failed'; delivery: 'delivered' | 'read' | null; error: string | null }

/** "Message read", "Not sent: …" */
export function describeMessage({ status, delivery, error }: MessageState): string {
  if (status === 'Failed') return `No message: ${error ?? 'unknown reason'}`
  if (status === 'Queued') return error ? `Message waiting: ${error}` : 'Message waiting'
  return delivery === 'read' ? 'Message read' : delivery === 'delivered' ? 'Message delivered' : 'Message sent'
}
