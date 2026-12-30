// Creates .env with secrets unique to this school. Never overwrites an existing
// .env: the database volume is locked to the password it was created with.
import { createHmac, randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const target = process.argv[2] ?? '.env'
if (existsSync(target)) {
  console.log(`${target} already exists, keeping it`)
  process.exit(0)
}

const hex = (bytes) => randomBytes(bytes).toString('hex')
const jwtSecret = hex(32)
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

function sign(role) {
  const iat = Math.floor(Date.now() / 1000)
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'school-erp', iat, exp: iat + 10 * 365 * 86400 })}`
  return `${body}.${createHmac('sha256', jwtSecret).update(body).digest('base64url')}`
}

writeFileSync(
  target,
  `# Created by start-school-server.bat. Keep a copy somewhere safe and never share it:
# without this file the school database and the saved tunnel token cannot be opened.
POSTGRES_PASSWORD=${hex(24)}
JWT_SECRET=${jwtSecret}
SUPABASE_ANON_KEY=${sign('anon')}
SUPABASE_SERVICE_ROLE_KEY=${sign('service_role')}
TUNNEL_CONTROLLER_JWT=${sign('tunnel_controller')}
TUNNEL_CONTROLLER_SECRET=${hex(32)}
SETTINGS_ENCRYPTION_KEY=${hex(32)}
REALTIME_SECRET_KEY_BASE=${hex(32)}
REALTIME_ENC_KEY=${hex(8)}
REALTIME_RELEASE_COOKIE=${hex(28)}
PG_META_CRYPTO_KEY=${hex(16)}

# Optional: extra names this PC is reached by on the school network, separated by
# commas. IP addresses, single-word names and *.local names already work.
SCHOOL_LAN_HOSTNAMES=
`,
  { mode: 0o600 },
)
console.log(`Created ${target} with new secrets`)
