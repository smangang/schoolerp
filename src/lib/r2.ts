import { createHash, createHmac } from 'node:crypto'

/** Cloudflare R2, through its S3 interface. */
export interface R2Access { host: string; bucket: string; keyId: string; secret: string }
export interface R2File { key: string; size: number }

const HOST = /^[0-9a-f]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com$/
const MINUTE = 60_000

/** The server's name from an account ID or an address copied from Cloudflare. Null for any other server. */
export function readR2Host(text: string): string | null {
  const name = text.trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/.*$/, '')
  const host = /^[0-9a-f]{32}$/.test(name) ? `${name}.r2.cloudflarestorage.com` : name
  return HOST.test(host) ? host : null
}
export const isBucketName = (text: string) => /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(text)

/** Cloudflare said no. Any other error means that it could not be reached. */
export class R2Refusal extends Error {
  status: number
  constructor(status: number, code: string) {
    super(`Cloudflare R2 answered ${status} ${code}`)
    this.status = status
  }
}

const encode = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`)
const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
const hmac = (key: string | Buffer, text: string) => createHmac('sha256', key).update(text).digest()

interface SignedRequest { method: string; host: string; path: string; query?: Record<string, string>; headers?: Record<string, string>; body?: Uint8Array }

/** AWS Signature Version 4, which R2 uses too. Returns the headers to send and the query as signed. */
export function sign({ method, host, path, query = {}, headers = {}, body }: SignedRequest, keyId: string, secret: string, now = new Date(), region = 'auto') {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const scope = `${time.slice(0, 8)}/${region}/s3/aws4_request`
  const search = Object.keys(query).sort().map((name) => `${encode(name)}=${encode(query[name])}`).join('&')
  const hash = sha256(body ?? '')
  const all: Record<string, string> = { ...headers, host, 'x-amz-content-sha256': hash, 'x-amz-date': time }
  const names = Object.keys(all).sort()
  const request = [method, path.split('/').map(encode).join('/'), search, ...names.map((name) => `${name}:${all[name]}`), '', names.join(';'), hash].join('\n')
  const key = hmac(hmac(hmac(hmac(`AWS4${secret}`, time.slice(0, 8)), region), 's3'), 'aws4_request')
  const signature = hmac(key, ['AWS4-HMAC-SHA256', time, scope, sha256(request)].join('\n')).toString('hex')
  const authorization = `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`
  // fetch adds the host itself. Without "identity" the length of an answer could be that of a compressed one.
  delete all.host
  return { search, headers: { ...all, authorization, 'accept-encoding': 'identity' } as Record<string, string> }
}

async function call({ host, bucket, keyId, secret }: R2Access, method: string, key: string, options: Pick<SignedRequest, 'query' | 'headers' | 'body'> = {}, signal: AbortSignal | undefined = AbortSignal.timeout(MINUTE / 2)) {
  const path = `/${bucket}${key && `/${key}`}`
  const { search, headers } = sign({ method, host, path, ...options }, keyId, secret)
  const response = await fetch(`https://${host}${path}${search && `?${search}`}`, { method, headers, body: options.body as BodyInit | undefined, signal, cache: 'no-store', redirect: 'error' })
  if (response.ok) return response
  const code = tag(await response.text().catch(() => ''), 'Code') ?? ''
  if (response.status >= 500 || response.status === 408 || response.status === 429) throw new Error(`Cloudflare R2 answered ${response.status} ${code}`)
  throw new R2Refusal(response.status, code)
}

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]

export function readList(xml: string): R2File[] {
  return [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(([, item]) => ({ key: tag(item, 'Key') ?? '', size: Number(tag(item, 'Size')) }))
}

export async function listFiles(access: R2Access, prefix: string): Promise<R2File[]> {
  const files: R2File[] = []
  let next: string | undefined
  do {
    const xml = await (await call(access, 'GET', '', { query: { 'list-type': '2', prefix, ...(next && { 'continuation-token': next }) } })).text()
    if (!xml.includes('<ListBucketResult')) throw new Error('Cloudflare R2 sent no list')
    files.push(...readList(xml))
    next = tag(xml, 'NextContinuationToken')
  } while (next)
  return files
}

export const getFile = (access: R2Access, key: string, signal?: AbortSignal) => call(access, 'GET', key, {}, signal ?? new AbortController().signal)
export const getStart = async (access: R2Access, key: string, length: number) =>
  new Uint8Array(await (await call(access, 'GET', key, { headers: { range: `bytes=0-${length - 1}` } })).arrayBuffer())
export const putSmall = (access: R2Access, key: string, body: Uint8Array) => call(access, 'PUT', key, { body })

/** Under a bucket lock a file cannot go yet. False then. */
export async function removeFile(access: R2Access, key: string): Promise<boolean> {
  try {
    await call(access, 'DELETE', key)
    return true
  } catch (error) {
    if (error instanceof R2Refusal && error.status === 409) return false
    throw error
  }
}

/** School connections drop, so a part is sent again a few times before the upload is given up. */
async function patiently<T>(work: () => Promise<T>, waits = [5_000, 20_000, 60_000, 120_000]): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await work()
    } catch (error) {
      if (error instanceof R2Refusal || tries >= waits.length) throw error
      await new Promise((resolve) => setTimeout(resolve, waits[tries]))
    }
  }
}

/** Uploads a file in parts. It appears in the bucket only when all of them have arrived. */
export async function putFile(access: R2Access, key: string, parts: AsyncIterable<Uint8Array>, onPart: (bytes: number) => void): Promise<void> {
  const uploadId = tag(await (await patiently(() => call(access, 'POST', key, { query: { uploads: '' } }))).text(), 'UploadId')
  if (!uploadId) throw new Error('Cloudflare R2 did not start the upload')
  try {
    const etags: string[] = []
    for await (const body of parts) {
      const query = { partNumber: String(etags.length + 1), uploadId }
      const response = await patiently(() => call(access, 'PUT', key, { query, body }, AbortSignal.timeout(10 * MINUTE)))
      etags.push(response.headers.get('etag') ?? '')
      onPart(body.length)
    }
    const list = etags.map((etag, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${etag}</ETag></Part>`).join('')
    const body = Buffer.from(`<CompleteMultipartUpload>${list}</CompleteMultipartUpload>`)
    await call(access, 'POST', key, { query: { uploadId }, body }, AbortSignal.timeout(5 * MINUTE))
  } catch (error) {
    // Otherwise the parts stay in the bucket and are paid for.
    await call(access, 'DELETE', key, { query: { uploadId } }).catch(() => {})
    throw error
  }
}
