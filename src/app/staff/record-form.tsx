'use client'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { BLOOD_GROUPS, CONTRACT_LABEL, CONTRACTS, DEPARTMENTS, GENDERS, JOB_TITLES, KINDS, MARITAL, STAFF_KIND_LABEL, TEACHER_LEVEL_LABEL, TEACHER_LEVELS, type Employee } from '@/lib/payroll'
import { randomId } from '@/lib/random-id'
import { useAction } from '@/lib/use-action'
import { addEmployee, changeEmployee } from './actions'

export interface AccountChoice { id: string; name: string; label: string; phone: string | null; teaching: boolean }

/** Adds a record, or changes the `saved` one. `chosen` is the sign-in account that the new record is for. */
export function RecordForm({ accounts, now, saved, chosen }: { accounts: AccountChoice[]; now: string; saved?: Employee; chosen?: AccountChoice }) {
  const { message, pending, run } = useAction()
  const [id] = useState(randomId)
  const [kind, setKind] = useState(saved?.kind ?? (chosen ? (chosen.teaching ? 'Teaching' : 'NonTeaching') : ''))
  const text = (key: keyof Employee) => String(saved?.[key] ?? '')
  const group = 'grid gap-5 sm:grid-cols-2'
  return (
    <form className="space-y-8 rounded-lg border bg-card p-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      run(() => (saved ? changeEmployee(saved.id, data) : addEmployee(id, data)))
    }}>
      <section className={group} aria-label="Person and job">
        <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" defaultValue={saved?.full_name ?? chosen?.name} maxLength={200} autoComplete="off" required /></Field>
        <Field id="phone" label="Phone" optional><Input id="phone" name="phone" type="tel" defaultValue={saved ? text('phone') : chosen?.phone ?? ''} maxLength={20} autoComplete="off" /></Field>
        <Field id="kind" label="Teaching or non-teaching">
          <Select id="kind" name="kind" required value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="" disabled>Choose</option>
            {KINDS.map((kind) => <option key={kind} value={kind}>{STAFF_KIND_LABEL[kind]}</option>)}
          </Select>
        </Field>
        <Field id="job_title" label="Job">
          <Input id="job_title" name="job_title" list="jobs" defaultValue={saved?.job_title ?? (chosen?.teaching ? 'Teacher' : '')} maxLength={80} autoComplete="off" required />
          <datalist id="jobs">{JOB_TITLES.map((job) => <option key={job} value={job} />)}</datalist>
        </Field>
        <Field id="contract" label="Employed as"><Select id="contract" name="contract" defaultValue={saved?.contract ?? 'Permanent'}>{CONTRACTS.map((one) => <option key={one} value={one}>{CONTRACT_LABEL[one]}</option>)}</Select></Field>
        <Field id="profile_id" label="Sign-in account" hint="Lets the person see their payslips, and counts their unpaid leave.">
          <Select id="profile_id" name="profile_id" defaultValue={saved?.profile_id ?? chosen?.id ?? ''} aria-describedby="profile_id-hint">
            <option value="">None</option>
            {accounts.map(({ id, name, label }) => <option key={id} value={id}>{name}, {label}</option>)}
          </Select>
        </Field>
        <Field id="joined_on" label="Joined on"><Input id="joined_on" name="joined_on" type="date" defaultValue={text('joined_on')} required /></Field>
        <Field id="left_on" label="Last day of work" optional hint="Salary is paid up to this day."><Input id="left_on" name="left_on" type="date" defaultValue={text('left_on')} aria-describedby="left_on-hint" /></Field>
        <Field id="department" label="Department" optional>
          <Input id="department" name="department" list="departments" defaultValue={text('department')} maxLength={80} autoComplete="off" />
          <datalist id="departments">{DEPARTMENTS.map((one) => <option key={one} value={one} />)}</datalist>
        </Field>
        <Field id="work_hours" label="Hours of work" optional hint="Leave it empty for someone who keeps the school timings."><Input id="work_hours" name="work_hours" defaultValue={text('work_hours')} placeholder="6 am to 2 pm" aria-describedby="work_hours-hint" maxLength={80} autoComplete="off" /></Field>
        <Field id="qualification" label="Highest qualification" optional><Input id="qualification" name="qualification" defaultValue={text('qualification')} maxLength={200} /></Field>
        {kind === 'Teaching' && (
          <>
            <Field id="teacher_level" label="Teaches as" optional><Select id="teacher_level" name="teacher_level" defaultValue={text('teacher_level')}><option value="">Not chosen</option>{TEACHER_LEVELS.map((one) => <option key={one} value={one}>{TEACHER_LEVEL_LABEL[one]}</option>)}</Select></Field>
            <Field id="teaches" label="Subjects" optional><Input id="teaches" name="teaches" defaultValue={text('teaches')} placeholder="Mathematics, Science" maxLength={200} autoComplete="off" /></Field>
          </>
        )}
      </section>
      <section aria-labelledby="bank" className="space-y-4">
        <h3 id="bank" className="text-lg font-bold">Bank and deductions</h3>
        <div className={group}>
          <Field id="bank_account" label="Account number" optional><Input id="bank_account" name="bank_account" inputMode="numeric" defaultValue={text('bank_account')} maxLength={26} autoComplete="off" /></Field>
          <Field id="bank_ifsc" label="IFSC" optional><Input id="bank_ifsc" name="bank_ifsc" defaultValue={text('bank_ifsc')} maxLength={14} autoComplete="off" className="uppercase" /></Field>
          <Field id="bank_name" label="Bank" optional><Input id="bank_name" name="bank_name" defaultValue={text('bank_name')} maxLength={80} autoComplete="off" /></Field>
          <Field id="pan" label="PAN" optional><Input id="pan" name="pan" defaultValue={text('pan')} maxLength={12} autoComplete="off" className="uppercase" /></Field>
          <Field id="uan" label="UAN for Provident Fund" optional><Input id="uan" name="uan" inputMode="numeric" defaultValue={text('uan')} maxLength={16} autoComplete="off" /></Field>
        </div>
        <label className="flex items-center gap-3"><input type="checkbox" name="pf" defaultChecked={saved?.pf ?? false} className="size-5 shrink-0 accent-primary" />Provident Fund is held back</label>
        <label className="flex items-center gap-3"><input type="checkbox" name="pt" defaultChecked={saved?.pt ?? true} className="size-5 shrink-0 accent-primary" />Professional tax is held back</label>
      </section>
      <section aria-labelledby="more" className="space-y-4">
        <h3 id="more" className="text-lg font-bold">More about the person</h3>
        <div className={group}>
          <Field id="birth_date" label="Date of birth" optional><Input id="birth_date" name="birth_date" type="date" max={now} defaultValue={text('birth_date')} /></Field>
          <Field id="gender" label="Gender" optional><Select id="gender" name="gender" defaultValue={text('gender')}><option value="">Not chosen</option>{GENDERS.map((one) => <option key={one} value={one}>{one}</option>)}</Select></Field>
          <Field id="email" label="Email" optional><Input id="email" name="email" type="email" defaultValue={text('email')} maxLength={254} autoComplete="off" /></Field>
          <Field id="relative_name" label="Father, mother or spouse" optional><Input id="relative_name" name="relative_name" defaultValue={text('relative_name')} maxLength={200} autoComplete="off" /></Field>
          <Field id="marital_status" label="Marital status" optional><Select id="marital_status" name="marital_status" defaultValue={text('marital_status')}><option value="">Not chosen</option>{MARITAL.map((one) => <option key={one} value={one}>{one}</option>)}</Select></Field>
          <Field id="blood_group" label="Blood group" optional><Select id="blood_group" name="blood_group" defaultValue={text('blood_group')}><option value="">Not chosen</option>{BLOOD_GROUPS.map((one) => <option key={one} value={one}>{one}</option>)}</Select></Field>
          <Field id="emergency_contact" label="Call in an emergency" optional><Input id="emergency_contact" name="emergency_contact" defaultValue={text('emergency_contact')} placeholder="Name and phone" maxLength={200} /></Field>
        </div>
        <label className="flex items-center gap-3"><input type="checkbox" name="whatsapp" defaultChecked={!saved?.whatsapp_off} className="size-5 shrink-0 accent-primary" />Gets WhatsApp notices from the school</label>
        <Field id="address" label="Address" optional><Textarea id="address" name="address" rows={2} defaultValue={text('address')} maxLength={500} /></Field>
        <Field id="home_address" label="Permanent address, if it is another" optional><Textarea id="home_address" name="home_address" rows={2} defaultValue={text('home_address')} maxLength={500} /></Field>
        <Field id="note" label="Note" optional hint="Only HR and the super admin read it."><Textarea id="note" name="note" rows={2} defaultValue={text('note')} maxLength={1000} aria-describedby="note-hint" /></Field>
      </section>
      {!saved && <p className="text-muted-foreground">{kind === 'Teaching' ? 'Education, earlier jobs' : 'Earlier jobs'}, documents and the salary come next, on the saved record.</p>}
      <Message message={message} />
      <Button disabled={pending}>{pending ? 'Saving…' : saved ? 'Save changes' : 'Add staff record'}</Button>
    </form>
  )
}
