import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getGatewayState } from '@/lib/gateway'
import { isExternalRequest } from '@/lib/network'
import { GatewayPanel } from './gateway-panel'

export const metadata: Metadata = { title: 'Internet gateway' }

export default async function InternetGatewayPage() {
  const state = await getGatewayState()
  if (!state) notFound()
  return <GatewayPanel initial={state} viaInternet={isExternalRequest(await headers())} />
}
