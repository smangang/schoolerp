import { ModeSwitch } from './mode-switch'

/** Frame for the pages people see before they are signed in. */
export function EntryShell({ school, title, children }: { school: string; title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh md:grid-cols-[2fr_3fr]">
      <div className="flex items-end bg-bar px-6 py-8 text-bar-foreground md:px-10 md:py-12">
        <p className="text-3xl leading-tight font-bold text-balance [font-stretch:120%] md:text-4xl">{school}</p>
      </div>
      <div className="relative px-6 py-10 md:flex md:flex-col md:justify-center md:px-16">
        <ModeSwitch className="absolute top-3 right-3 text-primary" />
        <div className="max-w-sm">
          <h1 className="mb-6 text-2xl font-bold">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  )
}
