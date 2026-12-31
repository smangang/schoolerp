/** Runs once when the portal starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ checkOpenOrders }, { sendWhatsApp }, { saveCloudCopy }] = await Promise.all([import('./lib/online-payments'), import('./lib/whatsapp-sender'), import('./lib/cloud-backup')])
  everyMinute('Checking online payments', checkOpenOrders)
  everyMinute('Sending WhatsApp messages', sendWhatsApp)
  everyMinute('Saving the backup in the cloud', saveCloudCopy)
}

function everyMinute(what: string, job: () => Promise<void>) {
  const run = async () => {
    await job().catch((error) => console.error(`${what} failed:`, error.message))
    // Started again only after it finished, so a job never overlaps itself.
    setTimeout(run, 60_000)
  }
  setTimeout(run, 10_000)
}
