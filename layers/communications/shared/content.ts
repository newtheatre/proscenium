// What a campaign body may hold (part 3, "Content"): a small part of Markdown, a button (a paragraph
// that is one link), a --- divider, and two merge fields. Shared so the editor checks as the server does.

/** `{{ first_name | fallback }}`, `{{ theatre }}`, or anything else in braces, which is refused. */
const FIELD = /\{\{\s*([^}|]*?)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g // not-policy: the merge-field syntax
// A line starting `::` names a block; none is declared yet beyond what Markdown draws.
const BLOCK = /^\s*::([a-z][a-z0-9-]*)/gm // not-policy: the block syntax
const FIRST_NAME = 'first_name'
const THEATRE = 'theatre'
export const SUBJECT_MAX = 150 // not-policy: as the table's CHECK
export const BODY_MAX = 10_000 // not-policy: far longer than a notice should be

export type ContentProblem = 'subject' | 'body' | 'unknown-field' | 'fallback' | 'unknown-block'

/** Every reason the subject and body cannot be sent yet, each once, in a fixed order. */
export function contentProblems(subject: string | null, body: string | null): ContentProblem[] {
  const found = new Set<ContentProblem>()
  if (!subject?.trim()) found.add('subject')
  if (!body?.trim()) found.add('body')
  for (const text of [subject ?? '', body ?? '']) for (const problem of fieldProblems(text)) found.add(problem)
  if ([...(body ?? '').matchAll(BLOCK)].length) found.add('unknown-block')
  return (['subject', 'body', 'unknown-field', 'fallback', 'unknown-block'] as const).filter(p => found.has(p))
}

function fieldProblems(text: string): ContentProblem[] {
  return [...text.matchAll(FIELD)].flatMap(([, name, fallback]): ContentProblem[] => {
    if (name === FIRST_NAME) return fallback?.trim() ? [] : ['fallback']
    return name === THEATRE && fallback === undefined ? [] : ['unknown-field']
  })
}

/** The first word of a person's name, or the fallback the writer gave when there is none. */
export function firstName(name: string | null | undefined, fallback: string): string {
  return name?.trim().split(/\s+/)[0] || fallback
}

/**
 * The body as core's renderer reads it: each `{{ first_name | x }}` becomes a variable of its own,
 * so a name is always escaped as text and never read as Markdown.
 */
export function withFields(text: string, name: string | null, key = 'firstName'): { text: string, values: Record<string, string> } {
  const values: Record<string, string> = {}
  let n = 0
  const out = text.replace(FIELD, (whole, field: string, fallback?: string) => {
    if (field !== FIRST_NAME) return whole
    const variable = `${key}${n++}`
    values[variable] = firstName(name, fallback?.trim() ?? '')
    return `{{ ${variable} }}`
  })
  return { text: out, values }
}
