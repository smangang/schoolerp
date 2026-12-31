import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { today } from '@/lib/dates'

/** A plain form, so leaving a register with unsaved marks brings up the browser's warning. */
export function DayForm({ day }: { day: string }) {
  return (
    <form className="flex items-end gap-3">
      <div>
        <label htmlFor="date" className="mb-1 block font-semibold">Day</label>
        <Input id="date" name="date" type="date" max={today()} defaultValue={day} key={day} className="w-44" required />
      </div>
      <Button variant="outline">Show</Button>
    </form>
  )
}
