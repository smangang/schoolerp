'use client'
import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { CertificatePreview, type PreviewSchool, type PreviewSignatures } from '@/components/certificate-preview'
import { Field } from '@/components/field'
import { Message } from '@/components/message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { checkDesign, DEFAULT_DESIGNS, designColors, largestLogo, LOGO_PLACES, LOGO_SIZE, MAX_SIGN, MAX_SIGNS, MAX_TITLE, MAX_WORDING, NAME_FONTS, PLACEHOLDERS, SAMPLE, STYLES, WATERMARK_SIZE, type Design, type LogoPlace, type NameFont, type Style } from '@/lib/certificate-design'
import type { CertificateType } from '@/lib/certificates'
import { assetUrl } from '@/lib/cms'
import { readHex } from '@/lib/theme'
import { shrinkImage } from '@/lib/shrink-image'
import { useAction } from '@/lib/use-action'
import { resetDesign, saveDesign } from '../actions'

const CHOICE = 'flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/40'
const LINK = 'text-primary underline underline-offset-4'
const LARGEST = 2400

export function DesignForm({ type, saved, changed, school, signatures }: { type: CertificateType; saved: Design; changed: boolean; school: PreviewSchool; signatures: PreviewSignatures | null }) {
  const { message, pending, run } = useAction()
  const [design, setDesign] = useState(saved)
  const [colors, setColors] = useState({ main: saved.main ?? '', accent: saved.accent ?? '' })
  const [file, setFile] = useState<{ file: File; url: string } | null>(null)
  const wording = useRef<HTMLTextAreaElement>(null), picker = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url) }, [file])
  const set = (part: Partial<Design>) => setDesign((now) => ({ ...now, ...part }))

  const transfer = type === 'TC'
  const typed = { ...design, main: colors.main ? (readHex(colors.main) ?? colors.main) : null, accent: colors.accent ? (readHex(colors.accent) ?? colors.accent) : null }
  const checked = checkDesign(type, typed), problem = 'error' in checked ? checked.error : null
  // While a colour is half typed, the preview keeps to the school's.
  const shown = { ...typed, signs: typed.signs.filter((sign) => sign.trim()), main: readHex(colors.main), accent: readHex(colors.accent), logoSize: Math.min(design.logoSize, largestLogo(type, design.landscape)) }
  const picture = file?.url ?? (design.background && assetUrl(design.background))

  const insert = (text: string) => {
    const box = wording.current!, start = box.selectionStart, end = box.selectionEnd
    set({ wording: (design.wording.slice(0, start) + text + design.wording.slice(end)).slice(0, MAX_WORDING) })
    requestAnimationFrame(() => { box.focus(); box.setSelectionRange(start + text.length, start + text.length) })
  }
  const pick = async (chosen: File | undefined) => {
    if (!chosen) return
    const small = await shrinkImage(chosen, LARGEST)
    // The test print sends the field itself, so the smaller picture takes its place there too.
    const list = new DataTransfer()
    list.items.add(small)
    if (picker.current) picker.current.files = list.files
    setFile({ file: small, url: URL.createObjectURL(small) })
  }
  const dropPicture = () => {
    if (picker.current) picker.current.value = ''
    setFile(null)
    set({ background: null })
  }
  const save = () => {
    const form = new FormData()
    if (file) form.append('files', file.file)
    run(() => saveDesign(type, typed, form))
  }

  return (
    <form method="post" encType="multipart/form-data" className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]" onSubmit={(event) => {
      // The test print goes to a new tab as an ordinary form.
      if ((event.nativeEvent as SubmitEvent).submitter?.hasAttribute('formtarget')) return
      event.preventDefault()
      save()
    }}>
      <input type="hidden" name="design" value={JSON.stringify(typed)} />
      <div className="order-first space-y-4 lg:sticky lg:top-4 lg:order-last">
        <h2 className="text-xl font-bold">Preview</h2>
        <div className="rounded-lg bg-muted p-3"><CertificatePreview type={type} design={shown} school={school} background={picture} signatures={signatures} className="w-full shadow-sm" /></div>
        <p className="text-muted-foreground">An invented student. {design.photo && 'Students without a photo in their record get no photo. '}</p>
      </div>

      <div className="space-y-8">
        <fieldset>
          <legend className="mb-3 text-xl font-bold">Style</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(STYLES) as Style[]).map((style) => (
              <label key={style} className={CHOICE}>
                <input type="radio" name="style" checked={design.style === style} onChange={() => set({ style })} className="mt-1 size-5 shrink-0 accent-primary" />
                <span><span className="block font-semibold">{STYLES[style].name}</span><span className="text-muted-foreground">{STYLES[style].about}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        {!transfer && (
          <fieldset>
            <legend className="mb-3 text-xl font-bold">Paper</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[false, true].map((landscape) => <label key={String(landscape)} className={CHOICE}><input type="radio" name="paper" checked={design.landscape === landscape} onChange={() => set({ landscape })} className="mt-1 size-5 shrink-0 accent-primary" /><span className="font-semibold">{landscape ? 'A4, wide' : 'A4, upright'}</span></label>)}
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-3">
          <legend className="text-xl font-bold">Colours</legend>
          <ColorField label="Main colour" value={colors.main} automatic={school.colors.main} onChange={(main) => setColors({ ...colors, main })} />
          <ColorField label="Second colour" value={colors.accent} automatic={school.colors.accent} onChange={(accent) => setColors({ ...colors, accent })} />
          {shown.main && designColors(shown, school.colors).main !== shown.main && <p className="text-wait">The main colour is printed darker, so that the title can be read on white paper.</p>}
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="mb-3 text-xl font-bold">Text</legend>
          <Field id="title" label="Title"><Input id="title" value={design.title} onChange={(event) => set({ title: event.target.value })} maxLength={MAX_TITLE} autoComplete="off" /></Field>
          {transfer ? <p className="text-muted-foreground">The numbered lines of a transfer certificate are fixed, because boards ask for them.</p> : (
            <>
              <Field id="wording" label="Wording" hint="A new line starts a new paragraph. A line with only {name} is printed large. Words in [square brackets] are left out when the student’s record or the form has nothing for them.">
                <Textarea ref={wording} id="wording" rows={8} value={design.wording} onChange={(event) => set({ wording: event.target.value })} maxLength={MAX_WORDING} aria-describedby="wording-hint" />
              </Field>
              <div>
                <p className="mb-2 font-semibold">Put in where the cursor is</p>
                <div className="flex flex-wrap gap-2">{PLACEHOLDERS[type].map((name) => <button key={name} type="button" onClick={() => insert(`{${name}}`)} className="rounded-md border border-input bg-card px-3 py-1.5 hover:bg-muted">{name}</button>)}</div>
                {type === 'Character' && <p className="mt-2 text-muted-foreground">“studies” becomes “is studying at this school, in” or “studied at this school, last in”, and “are” becomes “are” or “were”.</p>}
              </div>
              <Check label="Text in the centre" checked={design.centred} onChange={(centred) => set({ centred })} />
            </>
          )}
          <fieldset>
            <legend className="mb-2 font-semibold">Name of the student</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(NAME_FONTS) as NameFont[]).map((font) => (
                <label key={font} className={CHOICE}>
                  <input type="radio" name="name-font" checked={design.nameFont === font} onChange={() => set({ nameFont: font })} className="mt-1 size-5 shrink-0 accent-primary" />
                  <span className="min-w-0"><span className="block">{NAME_FONTS[font].name}</span><span aria-hidden className="block leading-tight" style={NAME_FONTS[font].file ? { fontFamily: `'${NAME_FONTS[font].name}'`, fontSize: 26 * NAME_FONTS[font].size } : { fontWeight: 700, fontSize: 26 }}>{SAMPLE[type].name}</span></span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-muted-foreground">Names with letters these typefaces do not have are printed like the other text.</p>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="font-semibold">Signatures, left to right</legend>
            {Array.from({ length: MAX_SIGNS }, (_, i) => <Input key={i} aria-label={`Signature ${i + 1}`} value={design.signs[i] ?? ''} onChange={(event) => set({ signs: Array.from({ length: MAX_SIGNS }, (_, at) => (at === i ? event.target.value : (design.signs[at] ?? ''))) })} maxLength={MAX_SIGN} placeholder={i ? 'Left out' : undefined} autoComplete="off" />)}
            <p className="text-muted-foreground">“Principal” gets the name from School details. Pictures of signatures are {signatures ? 'on' : 'off'} for this kind. <Link href="/admin/students/certificates/signatures" className={LINK}>Signatures on certificates</Link></p>
          </fieldset>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-3 text-xl font-bold">Pictures</legend>
          <Check label="School logo" checked={design.logo} onChange={(logo) => set({ logo })} />
          {design.logo && (
            <div className="grid gap-4 pl-8 sm:grid-cols-2">
              <Field id="logo-place" label="Place"><Select id="logo-place" value={design.logoPlace} onChange={(event) => set({ logoPlace: event.target.value as LogoPlace })}>{Object.entries(LOGO_PLACES).map(([place, label]) => <option key={place} value={place}>{label}</option>)}</Select></Field>
              <SizeField id="logo-size" label="Size" value={shown.logoSize} least={LOGO_SIZE.least} most={largestLogo(type, design.landscape)} onChange={(logoSize) => set({ logoSize })} />
            </div>
          )}
          <Check label="School logo, large and pale, behind the text" checked={design.watermark} onChange={(watermark) => set({ watermark })} />
          {design.watermark && <div className="pl-8 sm:w-1/2"><SizeField id="watermark-size" label="Size behind the text" value={design.watermarkSize} least={WATERMARK_SIZE.least} most={WATERMARK_SIZE.most} onChange={(watermarkSize) => set({ watermarkSize })} /></div>}
          {!transfer && <Check label="Photo of the student" checked={design.photo} onChange={(photo) => set({ photo })} />}
          {!school.logo && (design.logo || design.watermark) && <p className="text-wait">The school has no logo yet. Add one under School details.</p>}
          <Field id="background" label="Your own background" optional hint={`A picture of the whole empty sheet, ${design.landscape ? 'wide' : 'upright'}, in place of the style’s frame. JPG or PNG.`}>
            <input ref={picker} id="background" name="background" type="file" accept="image/jpeg,image/png" onChange={(event) => void pick(event.target.files?.[0])} aria-describedby="background-hint" className="block w-full rounded-md border border-input bg-card p-2 file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-muted file:px-3 file:font-semibold" />
          </Field>
          {picture && <button type="button" onClick={dropPicture} className={LINK}>Take the background away</button>}
        </fieldset>

        <div className="space-y-4">
          {problem ? <p role="alert" className="border-l-4 border-closed bg-card px-4 py-3 text-destructive">{problem}</p> : <Message message={message} />}
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending || Boolean(problem)}>{pending ? 'Saving…' : 'Save design'}</Button>
            <Button variant="outline" formAction={`/admin/settings/certificates/${type.toLowerCase()}/sample`} formTarget="_blank" disabled={Boolean(problem)}>Test print</Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => {
              if (!window.confirm('Go back to the supplied design? Your changes to this design are lost.')) return
              const back = () => { dropPicture(); setDesign(DEFAULT_DESIGNS[type]); setColors({ main: '', accent: '' }) }
              if (changed) run(() => resetDesign(type), back)
              else back()
            }}>Use the supplied design</Button>
          </div>
        </div>
      </div>
    </form>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <label className="flex items-start gap-3"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1 size-5 shrink-0 accent-primary" />{label}</label>
}

const MM = 25.4 / 72
function SizeField({ id, label, value, least, most, onChange }: { id: string; label: string; value: number; least: number; most: number; onChange: (size: number) => void }) {
  const size = `${Math.round(value * MM)} mm`
  return <div className="space-y-1.5"><label htmlFor={id} className="flex justify-between gap-4 font-semibold">{label}<span className="font-normal tabular-nums">{size}</span></label><input id={id} type="range" min={least} max={most} value={value} aria-valuetext={size} onChange={(event) => onChange(Number(event.target.value))} className="h-11 w-full accent-primary" /></div>
}

function ColorField({ label, value, automatic, onChange }: { label: string; value: string; automatic: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="flex flex-wrap items-center gap-3">
      <span id={id} className="w-36 font-semibold">{label}</span>
      <input type="color" aria-label={`Pick: ${label}`} value={readHex(value) ?? automatic} onChange={(event) => onChange(event.target.value)} className="h-11 w-14 cursor-pointer rounded-md border border-input bg-card p-1" />
      {value ? (
        <>
          <Input aria-label={`Code: ${label}`} value={value} onChange={(event) => onChange(event.target.value)} maxLength={9} spellCheck={false} autoComplete="off" className="w-28" />
          <button type="button" aria-label={`Use the school’s colour for ${label}`} onClick={() => onChange('')} className={LINK}>School’s colour</button>
        </>
      ) : <span className="text-muted-foreground">The school’s colour</span>}
    </div>
  )
}
