'use client'
import { useState } from 'react'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { changedColors, COLOR_ROLES, cssVariables, CUSTOM, makeTheme, readHex, SCHEMES, type Palette, type Tokens } from '@/lib/theme'
import { useAction } from '@/lib/use-action'
import { saveColors } from './actions'

const card = 'flex cursor-pointer flex-col gap-3 rounded-lg border bg-card p-4 has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/40'

export function ColorForm({ scheme, custom, school }: { scheme: string; custom: Palette | null; school: string }) {
  const { message, pending, run } = useAction()
  const [chosen, setChosen] = useState(scheme)
  // As typed. Empty means that the portal works the colour out.
  const [typed, setTyped] = useState<string[]>(() => (custom ?? [(SCHEMES[scheme] ?? SCHEMES.cobalt).colors[0], null, null, null, null]).map((one) => one ?? ''))
  const colors = typed.map((one) => (one ? readHex(one) : null))
  const wrong = typed.flatMap((one, i) => ((one || i === 0) && !colors[i] ? [i] : []))
  const own: Palette = [colors[0] ?? SCHEMES.cobalt.colors[0], ...colors.slice(1)]
  const palette = chosen === CUSTOM ? own : (SCHEMES[chosen] ?? SCHEMES.cobalt).colors
  const theme = makeTheme(palette), shown = [theme.light.primary, theme.light.bar, theme.light.background, theme.light.foreground, theme.light.signal]
  const changed = changedColors(own)
  const set = (at: number, value: string) => setTyped((all) => all.map((one, i) => (i === at ? value : one)))

  return (
    <form className="space-y-10" onSubmit={(event) => { event.preventDefault(); run(() => saveColors(chosen, chosen === CUSTOM ? own : [])) }}>
      <fieldset>
        <legend className="mb-3 text-xl font-bold">Colour scheme</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[...Object.entries(SCHEMES), [CUSTOM, { name: 'Your own colours', colors: own }] as const].map(([key, { name, colors }]) => (
            <label key={key} className={card}>
              <span className="flex items-center gap-2 font-semibold"><input type="radio" name="scheme" value={key} checked={chosen === key} onChange={() => setChosen(key)} className="size-5 shrink-0 accent-primary" />{name}</span>
              <span aria-hidden className="flex h-8 overflow-hidden rounded-md border">{colors.filter(Boolean).map((color, i) => <span key={i} className="flex-1" style={{ background: color! }} />)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {chosen === CUSTOM && (
        <fieldset className="max-w-2xl">
          <legend className="text-xl font-bold">Your own colours</legend>
          <p className="mb-3 text-muted-foreground">Choose one to five. The portal matches the others to your main colour.</p>
          <ul className="divide-y rounded-lg border bg-card">
            {COLOR_ROLES.map(({ label, hint }, i) => (
              <li key={label} className="grid gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p id={`color-${i}`} className="font-semibold">{label}</p>
                  <p className="text-muted-foreground">{hint}</p>
                  {wrong.includes(i) ? <p className="text-destructive">Enter a colour code such as #1d3c8f.</p>
                    : changed.includes(i) && <p className="text-wait">Shown a little {i === 2 ? 'lighter' : 'darker'}, so that text stays readable.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {typed[i] || i === 0 ? (
                    <>
                      <input type="color" aria-label={`Pick: ${label}`} value={colors[i] ?? shown[i]} onChange={(event) => set(i, event.target.value)} className="h-11 w-14 cursor-pointer rounded-md border border-input bg-card p-1" />
                      <Input aria-label={`Code: ${label}`} aria-invalid={wrong.includes(i)} value={typed[i]} onChange={(event) => set(i, event.target.value)} maxLength={9} spellCheck={false} autoComplete="off" className="w-28" />
                      {i > 0 && <button type="button" aria-label={`Match ${label} automatically`} onClick={() => set(i, '')} className="text-primary underline underline-offset-4">Automatic</button>}
                    </>
                  ) : (
                    <>
                      <span aria-hidden className="size-7 rounded-md border border-input" style={{ background: shown[i] }} /><span className="text-muted-foreground">Automatic</span>
                      <Button type="button" size="sm" variant="outline" aria-label={`Choose ${label}`} onClick={() => set(i, shown[i])}>Choose</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <section aria-labelledby="preview">
        <h2 id="preview" className="mb-3 text-xl font-bold">Preview</h2>
        <div className="grid gap-5 md:grid-cols-2"><Preview title="Light" tokens={theme.light} school={school} /><Preview title="Dark" tokens={theme.dark} school={school} dark /></div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button disabled={pending || (chosen === CUSTOM && wrong.length > 0)}>{pending ? 'Saving…' : 'Save colours'}</Button>
        <Message message={message} />
      </div>
    </form>
  )
}

/** A piece of the portal in colours that are not saved yet. Nothing in it can be pressed. */
function Preview({ title, tokens, school, dark }: { title: string; tokens: Tokens; school: string; dark?: boolean }) {
  return (
    <figure>
      <figcaption className="mb-1.5 font-semibold">{title}</figcaption>
      <div inert data-preview={title} style={{ ...cssVariables(tokens), colorScheme: dark ? 'dark' : 'light' } as React.CSSProperties} className="overflow-hidden rounded-lg border border-border bg-background text-foreground">
        <div className="flex items-center justify-between gap-4 bg-bar px-4 py-3 text-bar-foreground"><span className="truncate font-bold">{school}</span><span className="border-b-4 border-bar-foreground">Students</span></div>
        <p className="bg-signal px-4 py-2 text-signal-foreground">A notice for the school</p>
        <div className="space-y-3 p-4">
          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="font-semibold text-primary underline underline-offset-4">Class 1 A</p>
            <p className="text-muted-foreground">28 students</p>
            <p className="flex flex-wrap gap-x-4 font-semibold"><span className="text-open">26 present</span><span className="text-closed">1 absent</span><span className="text-wait">1 late</span></p>
          </div>
          <div className="flex gap-3"><span className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Save</span><span className="rounded-md border border-input bg-card px-4 py-2 font-semibold">Cancel</span></div>
        </div>
      </div>
    </figure>
  )
}
