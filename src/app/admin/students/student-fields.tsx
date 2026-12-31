import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { BLOOD_GROUPS, GENDER_OPTIONS, type ClassOption, type StudentInput } from '@/lib/students'

export function StudentFields({ student, classes, latestBirthDate }: { student: Partial<StudentInput>; classes: ClassOption[]; latestBirthDate: string }) {
  const place = student.class_id ? `${student.class_id}|${student.section_id ?? ''}` : ''
  return (
    <>
      <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" maxLength={200} autoComplete="off" defaultValue={student.full_name} required /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="admission_no" label="Admission number"><Input id="admission_no" name="admission_no" maxLength={40} autoComplete="off" defaultValue={student.admission_no} required /></Field>
        <Field id="roll_no" label="Roll number" optional><Input id="roll_no" name="roll_no" type="number" min={1} max={9999} defaultValue={student.roll_no ?? ''} /></Field>
      </div>
      <Field id="place" label="Class and section">
        <Select id="place" name="place" defaultValue={place} required>
          <option value="" disabled>Choose</option>
          {classes.map((option) => (
            <optgroup key={option.id} label={option.name}>
              {option.sections.map((section) => (
                <option key={section.id} value={`${option.id}|${section.id}`}>
                  {option.name} {section.section_name} ({section.capacity ? `${section.students} of ${section.capacity} seats taken` : section.students === 1 ? '1 student' : `${section.students} students`})
                </option>
              ))}
              <option value={`${option.id}|`}>{option.name}, no section yet</option>
            </optgroup>
          ))}
        </Select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="dob" label="Date of birth" optional><Input id="dob" name="dob" type="date" min="1950-01-01" max={latestBirthDate} defaultValue={student.dob ?? ''} /></Field>
        <Field id="gender" label="Gender" optional>
          <Select id="gender" name="gender" defaultValue={student.gender ?? ''}><option value="">Not recorded</option>{GENDER_OPTIONS.map((value) => <option key={value}>{value}</option>)}</Select>
        </Field>
        <Field id="blood_group" label="Blood group" optional>
          <Select id="blood_group" name="blood_group" defaultValue={student.blood_group ?? ''}><option value="">Not recorded</option>{BLOOD_GROUPS.map((value) => <option key={value}>{value}</option>)}</Select>
        </Field>
      </div>
      <Field id="guardian_name" label="Parent or guardian" optional><Input id="guardian_name" name="guardian_name" maxLength={200} autoComplete="off" defaultValue={student.guardian_name ?? ''} /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="guardian_phone" label="Phone" optional><Input id="guardian_phone" name="guardian_phone" type="tel" maxLength={20} autoComplete="off" defaultValue={student.guardian_phone ?? ''} /></Field>
        <Field id="guardian_email" label="Email" optional><Input id="guardian_email" name="guardian_email" type="email" maxLength={254} autoComplete="off" defaultValue={student.guardian_email ?? ''} /></Field>
      </div>
      <Field id="address" label="Home address" optional><Textarea id="address" name="address" rows={3} maxLength={500} defaultValue={student.address ?? ''} /></Field>
    </>
  )
}
