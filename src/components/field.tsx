import { Label } from '@/components/ui/label'

/** A labelled control. The control's id must match, and its hint is `<id>-hint`. */
export function Field({ id, label, hint, optional, children }: {
  id: string
  label: string
  hint?: string
  optional?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-base text-muted-foreground">{hint}</p>}
    </div>
  )
}
