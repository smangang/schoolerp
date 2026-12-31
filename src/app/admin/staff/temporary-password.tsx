import { CopyButton } from '@/components/copy-button'

export function TemporaryPassword({ name, email, mobile, admissionNo, password }: { name: string; email?: string; mobile?: string; admissionNo?: string; password: string }) {
  return (
    <section role="status" aria-label="Temporary password" className="max-w-xl rounded-2xl bg-primary p-2 text-primary-foreground">
      <div className="space-y-4 rounded-xl border-2 border-primary-foreground px-6 py-6">
        <p className="text-xl font-bold">Give these to {name}</p>
        <dl className="space-y-2">
          <div><dt>{mobile ? 'Mobile number' : admissionNo ? 'Admission number' : 'Email'}</dt><dd className="text-lg font-bold break-all">{mobile ?? admissionNo ?? email}</dd></div>
          <div><dt>Temporary password</dt><dd data-testid="password" className="text-3xl font-bold tracking-wide break-words">{password}</dd></div>
        </dl>
        <CopyButton text={password} label="Copy password" className="text-foreground" />
        <p>This password is shown only now. {name} chooses a new one at the first sign-in.</p>
      </div>
    </section>
  )
}
