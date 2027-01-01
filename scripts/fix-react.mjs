// Next.js 15 carries its own React, from August 2025, with a fault that React has corrected since: when a part of a page
// arrives a moment late, React starts the element around it again but goes on comparing with what is inside that element.
// It then reports error 418 and builds the whole page anew. This puts React's own correction into the copy that Next.js uses.
// Runs before every build. Next.js 16 may not need it; then this file and its two lines in package.json can go.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'

const FOLDER = new URL('../node_modules/next/dist/compiled/react-dom/cjs/', import.meta.url)
// The file the school uses, and the one of "npm run dev". The same code, with other names.
const FILES = { 'react-dom-client.production.js': ['replaySuspendedUnitOfWork', 'next'], 'react-dom-client.development.js': ['replayBeginWork', 'unitOfWork'] }

for (const [file, [name, fiber]] of Object.entries(FILES)) {
  const path = new URL(file, FOLDER), code = readFileSync(path, 'utf8')
  const start = code.indexOf(`function ${name}(`), end = code.indexOf('function throwAndUnwindWorkLoop(', start)
  const body = code.slice(start, end), place = `resetHooksOnUnwind(${fiber});`
  if (start >= 0 && end >= 0 && body.includes('popToNextHostParent(')) continue
  if (start < 0 || end < 0 || body.split(place).length !== 2 || !code.includes('function popToNextHostParent(')) throw new Error(`${file} of Next.js has changed. Check whether it still needs scripts/fix-react.mjs.`)
  const fix = `${place}
      if (${fiber} === hydrationParentFiber) {
        popToNextHostParent(${fiber});
        if (!isHydrating) isHydrating = true;
        else if (${fiber}.tag === 5 && ${fiber}.stateNode != null) nextHydratableInstance = ${fiber}.stateNode;
      }`
  writeFileSync(path, code.slice(0, start) + body.replace(place, () => fix) + code.slice(end))
  // Next.js takes an installed package for unchanged and would go on using what it built before.
  rmSync(new URL('../.next/cache', import.meta.url), { recursive: true, force: true })
  console.log(`Corrected ${file}`)
}
