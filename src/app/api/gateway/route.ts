import { getGatewayState } from '@/lib/gateway'

export async function GET() {
  const state = await getGatewayState()
  return state
    ? Response.json(state, { headers: { 'cache-control': 'no-store' } })
    : Response.json({ error: 'Not allowed' }, { status: 403 })
}
