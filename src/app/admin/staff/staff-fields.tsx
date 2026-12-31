import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { STAFF_ROLES } from '@/lib/staff-roles'
import { ROLES, type StaffAccount } from './roles'

export function StaffFields({ person, own }: { person?: StaffAccount; own?: boolean }) {
  return (
    <>
      <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" maxLength={200} autoComplete="off" defaultValue={person?.full_name} required /></Field>
      <Field id="email" label="Email" hint="Used to sign in. The portal does not send any mail to it.">
        <Input id="email" name="email" type="email" maxLength={254} autoComplete="off" defaultValue={person?.email} aria-describedby="email-hint" required />
      </Field>
      <Field id="phone" label="Phone" optional><Input id="phone" name="phone" type="tel" maxLength={20} autoComplete="off" defaultValue={person?.phone ?? ''} /></Field>
      {own ? (
        <p className="text-muted-foreground">You are a super admin. Only another super admin can change that.</p>
      ) : (
        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold">Role</legend>
          {STAFF_ROLES.map((role) => (
            <div key={role} className="flex gap-3 rounded-lg border bg-card p-4 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary">
              <input id={role} type="radio" name="role" value={role} defaultChecked={person?.role === role} aria-describedby={`${role}-hint`} className="mt-1 size-5 shrink-0 accent-primary" required />
              <div>
                <Label htmlFor={role}>{ROLES[role].label}</Label>
                <p id={`${role}-hint`} className="text-muted-foreground">{ROLES[role].hint}</p>
              </div>
            </div>
          ))}
        </fieldset>
      )}
    </>
  )
}
