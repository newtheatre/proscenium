// A programme spreadsheet as rows of text (C-63): CSV as written, or the first sheet of an XLSX
// workbook, read here without a library (a workbook is a zip of XML; DecompressionStream inflates it).
const MOST_UNPACKED = 20 * 1024 * 1024 // not-policy: a workbook unpacks to at most this, so a crafted zip cannot fill memory

/** CSV with quoted fields, doubled quotes and line breaks inside quotes; commas, or tabs where the first line has no comma. */
export function readCsv(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '')
  const firstLine = body.split(/\r?\n/, 1)[0] ?? ''
  const sep = !firstLine.includes(',') && firstLine.includes('\t') ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = []
  let at = 0
  while (at < body.length) {
    const { cell, next } = body[at] === '"' ? quotedCell(body, at) : plainCell(body, at, sep)
    row.push(cell)
    at = next
    if (body[at] === sep) {
      at++
      continue
    }
    rows.push(row)
    row = []
    at += body.startsWith('\r\n', at) ? 2 : 1
  }
  if (row.length) rows.push(row)
  return rows.filter(r => r.some(c => c.trim() !== ''))
}

function quotedCell(body: string, from: number): { cell: string, next: number } {
  let cell = ''
  let at = from + 1
  while (at < body.length) {
    if (body[at] === '"' && body[at + 1] === '"') {
      cell += '"'
      at += 2
    }
    else if (body[at] === '"') return { cell, next: at + 1 }
    else cell += body[at++]
  }
  return { cell, next: at }
}

function plainCell(body: string, from: number, sep: string): { cell: string, next: number } {
  let at = from
  while (at < body.length && body[at] !== sep && body[at] !== '\n' && body[at] !== '\r') at++
  return { cell: body.slice(from, at), next: at }
}

interface ZipEntry { name: string, method: number, offset: number, size: number, unpacked: number }

function entries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) { // not-policy: the zip end record and its longest comment
    if (view.getUint32(i, true) === 0x06054B50) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error('not-a-workbook')
  const count = view.getUint16(end + 10, true) // not-policy: the zip format's field offsets
  let at = view.getUint32(end + 16, true) // not-policy: the zip format's field offsets
  const found: ZipEntry[] = []
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014B50) throw new Error('not-a-workbook')
    const nameLength = view.getUint16(at + 28, true) // not-policy: the zip format's field offsets
    const skip = nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true) // not-policy: the zip format's field offsets
    found.push({
      method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), unpacked: view.getUint32(at + 24, true), offset: view.getUint32(at + 42, true), // not-policy: the zip format's field offsets
      name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)), // not-policy: the zip format's field offsets
    })
    at += 46 + skip // not-policy: the zip format's field offsets
  }
  if (found.reduce((sum, e) => sum + e.unpacked, 0) > MOST_UNPACKED) throw new Error('too-large')
  return found
}

async function unpack(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true) // not-policy: the zip format's field offsets
  const data = bytes.slice(start, start + entry.size)
  if (entry.method === 0) return new TextDecoder().decode(data)
  if (entry.method !== 8) throw new Error('not-a-workbook') // not-policy: the zip format's field offsets
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new TextDecoder().decode(await new Response(stream).arrayBuffer())
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }
const unescape = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
  if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(Number.parseInt(code.slice(2), 16)) // not-policy: hexadecimal
  if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)))
  return ENTITIES[code] ?? whole
})
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unescape(m[1]!)).join('')

/** The column number of a cell reference such as C7: A is 0. */
function column(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64 // not-policy: A to Z as 1 to 26
  return n - 1
}

/** The first sheet's sheet file, through the workbook's relationships. */
async function firstSheet(bytes: Uint8Array, files: Map<string, ZipEntry>): Promise<ZipEntry> {
  const workbook = files.get('xl/workbook.xml')
  const rels = files.get('xl/_rels/workbook.xml.rels')
  if (!workbook || !rels) throw new Error('not-a-workbook')
  const id = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(await unpack(bytes, workbook))?.[1]
  const target = [...(await unpack(bytes, rels)).matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(r => r.includes(`Id="${id}"`))
  const path = /Target="([^"]+)"/.exec(target ?? '')?.[1]
  const sheet = path && files.get(path.startsWith('/') ? path.slice(1) : `xl/${path}`)
  if (!sheet) throw new Error('not-a-workbook')
  return sheet
}

/** The first sheet of an XLSX workbook. A number stays as written (a date is a day count, read by the caller). */
export async function readXlsx(bytes: Uint8Array): Promise<string[][]> {
  const files = new Map(entries(bytes).map(e => [e.name, e]))
  const shared = files.get('xl/sharedStrings.xml')
  const strings = shared ? [...(await unpack(bytes, shared)).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]!)) : []
  const sheet = await unpack(bytes, await firstSheet(bytes, files))
  const rows: string[][] = []
  for (const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = []
    for (const c of row[1]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]!
      const inner = c[2] ?? ''
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]
      const type = /\bt="(\w+)"/.exec(attrs)?.[1]
      const raw = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
      const value = type === 's' ? strings[Number(raw)] ?? '' : type === 'inlineStr' ? texts(inner) : unescape(raw ?? '')
      cells[ref ? column(ref) : cells.length] = value
    }
    rows.push(Array.from(cells, c => c ?? ''))
  }
  return rows.filter(r => r.some(c => c.trim() !== ''))
}
