/** Day over month, like a tear-off calendar. Takes a date or a timestamp. */
export function DateBlock({ date }: { date: string }) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'Asia/Kolkata' }).format(new Date(date))
  return (
    <time dateTime={date} className="w-14 shrink-0 text-center leading-none text-primary">
      <span className="block text-3xl font-bold tabular-nums">{part({ day: 'numeric' })}</span>
      <span className="mt-1 block text-base">{part({ month: 'short' })} <span className="sr-only">{part({ year: 'numeric' })}</span></span>
    </time>
  )
}
