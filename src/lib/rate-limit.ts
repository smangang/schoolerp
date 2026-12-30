/** Counts events per key in memory. Restarting the portal clears it. */
export function createRateLimit(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  return (key: string, now = Date.now()): boolean => {
    for (const [other, times] of hits) if (times[times.length - 1] <= now - windowMs) hits.delete(other)
    const recent = (hits.get(key) ?? []).filter((time) => time > now - windowMs)
    if (recent.length >= limit) return false
    hits.set(key, [...recent, now])
    return true
  }
}
