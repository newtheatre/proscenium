// What a campaign body may hold (part 3, "Content"): a small part of Markdown, a button (a paragraph
// that is one link), a --- divider, an image block, and two merge fields. Shared so the editor checks as the server does.

/** `{{ first_name | fallback }}`, `{{ theatre }}`, or anything else in braces, which is refused. */
const FIELD = /\{\{\s*([^}|]*?)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g // not-policy: the merge-field syntax
// A line starting `::` names a block; `::image <file id>` is the only one so far.
const BLOCK = /^\s*::([a-z][a-z0-9-]*)(.*)$/gm // not-policy: the block syntax
export const IMAGE_LINE = /^\s*::image\s+(fil_[A-Za-z0-9_-]+)\s*$/gm // not-policy: the image block's syntax
const FIRST_NAME = 'first_name'
const THEATRE = 'theatre'
export const SUBJECT_MAX = 150 // not-policy: as the table's CHECK
export const BODY_MAX = 10_000 // not-policy: far longer than a notice should be

export type ContentProblem = 'subject' | 'body' | 'unknown-field' | 'fallback' | 'unknown-block' | 'image'

/** Every reason the subject and body cannot be sent yet, each once, in a fixed order. */
export function contentProblems(subject: string | null, body: string | null): ContentProblem[] {
  const found = new Set<ContentProblem>()
  if (!subject?.trim()) found.add('subject')
  if (!body?.trim()) found.add('body')
  for (const text of [subject ?? '', body ?? '']) for (const problem of fieldProblems(text)) found.add(problem)
  for (const [line, name] of (body ?? '').matchAll(BLOCK)) {
    if (name !== 'image') found.add('unknown-block')
    else if (!new RegExp(IMAGE_LINE.source).test(line)) found.add('image')
  }
  return (['subject', 'body', 'unknown-field', 'fallback', 'unknown-block', 'image'] as const).filter(p => found.has(p))
}

/** The file ids the body's image blocks name, in order. */
export function imageIds(body: string): string[] {
  return [...body.matchAll(IMAGE_LINE)].map(m => m[1]!)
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
