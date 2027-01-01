'use client'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'

function change() {
  const root = document.documentElement
  const mode = getComputedStyle(root).colorScheme === 'dark' ? 'light' : 'dark'
  root.dataset.mode = mode
  // Back to what the device does anyway, so from then on the portal follows the device again.
  const same = matchMedia('(prefers-color-scheme: dark)').matches === (mode === 'dark')
  document.cookie = `mode=${mode}; path=/; samesite=lax; max-age=${same ? 0 : 31_536_000}`
}

/** Switches this device between light and dark. The stylesheet shows the right one of the two, so nothing flickers while the page loads. */
export function ModeSwitch({ className }: { className?: string }) {
  return (
    <button type="button" onClick={change} className={cn('grid size-9 shrink-0 place-items-center rounded-md outline-none hover:bg-current/15 focus-visible:ring-3 focus-visible:ring-current/40', className)}>
      <span className="dark:hidden"><Moon aria-hidden className="size-5" /><span className="sr-only">Dark mode</span></span>
      <span className="hidden dark:block"><Sun aria-hidden className="size-5" /><span className="sr-only">Light mode</span></span>
    </button>
  )
}
