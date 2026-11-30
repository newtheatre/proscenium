// Images in a lesson section's text (K10, TR-39): a line `::image <file id>` names an image uploaded
// to the course's slot `training.lesson-media`; the rest is Markdown.

export const IMAGE_LINE = /^\s*::image\s+(fil_[A-Za-z0-9_-]+)\s*$/gm // not-policy: the image line's syntax

export function imageIds(body: string | null | undefined): string[] {
  return body ? [...body.matchAll(IMAGE_LINE)].map(m => m[1]!) : []
}

export type BodyPiece = { kind: 'text', text: string } | { kind: 'image', fileId: string }

/** The text between image lines, and each image line, in order. */
export function bodyPieces(body: string | null | undefined): BodyPiece[] {
  const out: BodyPiece[] = []
  let at = 0
  for (const m of (body ?? '').matchAll(IMAGE_LINE)) {
    const text = body!.slice(at, m.index).trim()
    if (text) out.push({ kind: 'text', text })
    out.push({ kind: 'image', fileId: m[1]! })
    at = m.index + m[0].length
  }
  const rest = (body ?? '').slice(at).trim()
  if (rest) out.push({ kind: 'text', text: rest })
  return out
}
