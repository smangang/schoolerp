/** Runs once when the portal starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { checkOpenOrders } = await import('./lib/online-payments')
  const check = async () => {
    await checkOpenOrders().catch((error) => console.error('Checking online payments failed:', error.message))
    // Started again only after it finished, so checks never overlap.
    setTimeout(check, 60_000)
  }
  setTimeout(check, 10_000)
}
