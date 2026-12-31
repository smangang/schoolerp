import { strToU8, zipSync } from 'fflate'

export type Kind = 'text' | 'number' | 'money' | 'date' | 'time'
export interface Column {
  name: string
  /** Text when left out, so that admission numbers and phone numbers keep their zeros. */
  kind?: Kind
  /** In letters. */
  width?: number
  /** Adds the column up below the list. The total follows the filter. */
  total?: boolean
  /** Grey, such as a Sunday. */
  shade?: boolean
}
export type Cell = string | number | null | undefined
export interface Sheet { name: string; columns: Column[]; rows: Cell[][] }

// The order of cellXfs below.
const STYLE: Record<Kind, number> = { text: 0, number: 0, money: 2, date: 3, time: 4 }
const HEAD = 1, TOTAL = 5, TOTAL_MONEY = 6, SHADE = 7, HEAD_SHADE = 8
const WIDTH: Record<Kind, number> = { text: 20, number: 10, money: 16, date: 13, time: 19 }

const xml = (text: string) => text
  // Characters that XML cannot hold would make Excel refuse the file.
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 1 is A, 27 is AA. */
export function columnName(n: number): string {
  let name = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

/** Excel counts days from 1900. A date is YYYY-MM-DD, and a time is turned into Indian time. */
export function serial(value: string, kind: 'date' | 'time'): number {
  const ms = kind === 'date' ? Date.parse(`${value.slice(0, 10)}T00:00:00Z`) : Date.parse(value) + 19_800_000
  return Math.round((ms / 86_400_000 + 25_569) * 86_400) / 86_400
}

function cell(ref: string, value: Cell, kind: Kind, style: number): string {
  const s = style ? ` s="${style}"` : ''
  if (value === null || value === undefined || value === '') return style === SHADE ? `<c r="${ref}"${s}/>` : ''
  if (typeof value === 'number') return `<c r="${ref}"${s}><v>${value}</v></c>`
  if (kind === 'date' || kind === 'time') return `<c r="${ref}"${s}><v>${serial(value, kind)}</v></c>`
  // Kept as text whatever it looks like, so a name that starts with "=" is never run as a formula.
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
}

function sheetXml({ columns, rows }: Sheet): string {
  const last = columnName(columns.length), end = rows.length + 1
  const line = (row: number, cells: string[]) => `<row r="${row}">${cells.join('')}</row>`
  const body = rows.map((row, i) => line(i + 2, columns.map(({ kind = 'text', shade }, at) => cell(`${columnName(at + 1)}${i + 2}`, row[at], kind, shade ? SHADE : STYLE[kind]))))
  const totals = rows.length && columns.some(({ total }) => total) ? [line(end + 2, columns.map(({ kind, total }, at) => {
    const name = columnName(at + 1)
    if (!total) return at ? '' : cell(`${name}${end + 2}`, 'Total', 'text', TOTAL)
    const sum = Math.round(rows.reduce((all, row) => all + (typeof row[at] === 'number' ? (row[at] as number) : 0), 0) * 100) / 100
    return `<c r="${name}${end + 2}" s="${kind === 'money' ? TOTAL_MONEY : TOTAL}"><f>SUBTOTAL(109,${name}2:${name}${end})</f><v>${sum}</v></c>`
  }))] : []
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${columns.map(({ kind = 'text', width }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width ?? WIDTH[kind]}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${line(1, columns.map(({ name, shade }, i) => cell(`${columnName(i + 1)}1`, name, 'text', shade ? HEAD_SHADE : HEAD)))}${body.join('')}${totals.join('')}</sheetData>`
    + `<autoFilter ref="A1:${last}${end}"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>`
    // Without this, Excel puts a green corner on every admission and phone number.
    + `<ignoredErrors><ignoredError sqref="A1:${last}${end}" numberStoredAsText="1"/></ignoredErrors></worksheet>`
}

const FONT = '<name val="Calibri"/><family val="2"/>'
// Lakhs and crores, as amounts are written in India.
const RUPEES = '[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;##,##0.00'
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
  + `<numFmts count="3"><numFmt numFmtId="164" formatCode="${RUPEES}"/><numFmt numFmtId="165" formatCode="dd\\-mm\\-yyyy"/><numFmt numFmtId="166" formatCode="dd\\-mm\\-yyyy\\ hh:mm"/></numFmts>`
  + `<fonts count="2"><font><sz val="11"/>${FONT}</font><font><b/><sz val="11"/>${FONT}</font></fonts>`
  + `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3E8F4"/><bgColor indexed="64"/></patternFill></fill></fills>`
  + `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
  + `<cellXfs count="9">${[[0, 0, 0], [0, 1, 0], [164, 0, 0], [165, 0, 0], [166, 0, 0], [0, 1, 0], [164, 1, 0], [0, 0, 2], [0, 1, 2]].map(([format, font, fill]) => `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`).join('')}</cellXfs>`
  + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

/** An Excel workbook. Every sheet has its headings in the first row, which stays in view and filters the list. */
export function workbook(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  // Excel allows 31 letters and none of these signs.
  const names = sheets.map(({ name }) => xml(name.replace(/[\\/?*:[\]]/g, ' ').slice(0, 31)))
  const files: Record<string, string> = {
    '[Content_Types].xml': `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${types}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rels}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rels}"><sheets>${names.map((name, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rels}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rels}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
  }
  sheets.forEach((sheet, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet) })
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])))
}
