// Redacting a person erased from someone else's words: whole mentions only, so a longer name or
// address that merely contains theirs (Quailes, Quaile-Smith, ros@example.org.uk) is left alone.

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Replaces each whole-word mention of a needle, ignoring case. */
export function redactor(needles: string[], replacement: string): (text: string) => string {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}.+_@-])(?:${needles.map(escape).join('|')})(?![\\p{L}\\p{N}@_-]|\\.[\\p{L}\\p{N}])`, 'giu')
  return text => text.replace(pattern, replacement)
}

/** The same, applied to every string inside a JSON value. */
export function redactJson(value: unknown, redact: (text: string) => string): unknown {
  if (typeof value === 'string') return redact(value)
  if (Array.isArray(value)) return value.map(v => redactJson(v, redact))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactJson(v, redact)]))
  return value
}
