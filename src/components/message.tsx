import { cn } from '@/lib/utils'

/** The result of the last change. Stays in the page while empty, so screen readers notice new text. */
export function Message({ message }: { message: { text: string; failed: boolean } | null }) {
  return (
    <p role="status" className={cn(message && 'border-l-4 bg-card px-4 py-3', message && (message.failed ? 'border-closed text-destructive' : 'border-open text-open'))}>
      {message?.text}
    </p>
  )
}
