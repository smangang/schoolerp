import assert from 'node:assert/strict'
import test from 'node:test'
import { contrast, toHex, toLch } from './colors.ts'
import { changedColors, makeTheme, pickPalette, readHex, readPalette, SCHEMES, themeCss, type Palette, type Tokens } from './theme.ts'

const TEXTS: [keyof Tokens, (keyof Tokens)[]][] = [
  ...(['foreground', 'muted-foreground', 'primary', 'destructive', 'open', 'wait', 'closed'] as const).map((one): [keyof Tokens, (keyof Tokens)[]] => [one, ['background', 'card', 'muted']]),
  ['primary-foreground', ['primary']], ['bar-foreground', ['bar']], ['signal-foreground', ['signal']], ['on-status', ['open', 'wait', 'closed', 'destructive']],
]
function check(name: string, palette: Palette) {
  for (const [mode, tokens] of Object.entries(makeTheme(palette))) {
    for (const [text, surfaces] of TEXTS) for (const surface of surfaces) {
      const ratio = contrast(tokens[text], tokens[surface])
      assert.ok(ratio >= 4.5, `${name}, ${mode}: ${text} ${tokens[text]} on ${surface} ${tokens[surface]} is ${ratio.toFixed(2)}`)
    }
    assert.ok(contrast(tokens.input, tokens.card) >= 3, `${name}, ${mode}: input`)
  }
}

test('colours survive the way to OKLCH and back', () => {
  for (const hex of ['#000000', '#ffffff', '#1d3c8f', '#f6c637', '#ff0000', '#00ff00', '#0000ff']) assert.equal(toHex(toLch(hex)), hex)
  assert.equal(contrast('#000000', '#ffffff'), 21)
})

test('ready-made schemes are readable as they are', () => {
  for (const [key, { name, colors }] of Object.entries(SCHEMES)) {
    check(name, colors)
    assert.deepEqual(changedColors(colors), [], key)
  }
})

test('any choice stays readable', () => {
  const some = ['#000000', '#ffffff', '#ffff00', '#00ff00', '#ff0000', '#0000ff', '#808080', '#ffc0cb', '#777700']
  for (const main of some) {
    check(main, [main, null, null, null, null])
    for (const other of some) check(`${main} ${other}`, [main, other, other, other, other])
  }
  assert.deepEqual(changedColors(['#ffff00', null, '#000000', null, null]), [0, 2])
})

test('only hex codes get in', () => {
  assert.equal(readHex(' 1D3C8F '), '#1d3c8f')
  assert.equal(readHex('#fa0'), '#ffaa00')
  for (const bad of ['', 'red', '#12345', '#1d3c8f;}', '#gggggg']) assert.equal(readHex(bad), null, bad)
  assert.ok(readPalette(['#1d3c8f', null, null, null, null]))
  for (const bad of [null, [], [null, null, null, null, null], ['#1d3c8f'], ['#1d3c8f}', null, null, null, null], ['#1d3c8f', '', null, null, null]]) assert.equal(readPalette(bad), null)
  assert.equal(pickPalette('unknown', null), SCHEMES.cobalt.colors)
  assert.equal(pickPalette('custom', ['x']), SCHEMES.cobalt.colors)
  assert.match(themeCss(SCHEMES.cobalt.colors), /^html:root\{--background:#f3f6fb;/)
})
