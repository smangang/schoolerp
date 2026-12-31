/** Runs once when the portal starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ checkOpenOrders }, { sendWhatsApp }] = await Promise.all([import('./lib/online-payments'), import('./lib/whatsapp-sender')])
  everyMinute('Checking online payments', checkOpenOrders)
  everyMinute('Sending WhatsApp messages', sendWhatsApp)
}

function everyMinute(what: string, job: () => Promise<void>) {
  const run = async () => {
    await job().catch((error) => console.error(`${what} failed:`, error.message))
    // Started again only after it finished, so a job never overlaps itself.
    setTimeout(run, 60_000)
  }
  setTimeout(run, 10_000)
}
