// A CSV cell and file (RFC 4180). Text a spreadsheet would run as a formula starts with a quote mark;
// a number, or a number written as text such as "-12.50", is left as it is so it still adds up.
const NUMBER = /^-?\d+(?:\.\d+)?$/
const FORMULA = /^[=+\-@\t\r]/

export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value !== 'number' && FORMULA.test(text) && !NUMBER.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** A whole file: one line per row, CRLF line ends. */
export const csvFile = (lines: readonly (readonly (string | number | null | undefined)[])[]): string => `${lines.map(l => l.map(csvCell).join(',')).join('\r\n')}\r\n`
