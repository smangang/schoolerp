import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

/** Name and place in the order. `others` leaves out the class being edited. */
export function ClassFields({ name, after, others }: { name?: string; after: string; others: { id: string; name: string }[] }) {
  return (
    <>
      <Field id="class-name" label="Class name"><Input id="class-name" name="name" maxLength={60} defaultValue={name} placeholder="Such as Nursery or LKG" required /></Field>
      <Field id="after" label="Place in the list">
        <Select id="after" name="after" defaultValue={after}>
          <option value="">First</option>
          {others.map((other) => <option key={other.id} value={other.id}>After {other.name}</option>)}
        </Select>
      </Field>
    </>
  )
}
