// The kinds of document the register keeps (part 4, governance.document-kind): Governance's own and
// any other module's. A kind whose module is off is not offered and refuses new documents (D1).
import { refuse, usePoint, useSetting } from '#kit'

export interface DocumentKind {
  id: string
  label: string
  attachesTo?: string
  reviewEvery: string | null
  signOffAbility?: string
  separateSigner: boolean
  required: boolean
  createAbility?: string
  mayBePublic: boolean
  template?: string
}

const DAY = 86_400 // not-policy: seconds in a day

export async function documentKinds(): Promise<DocumentKind[]> {
  return (await usePoint<DocumentKind>('governance.document-kind')).map(c => c.value)
}

export async function requireKind(id: string): Promise<DocumentKind> {
  return (await documentKinds()).find(k => k.id === id)
    ?? refuse('governance.document.unknown-kind', 'There is no such kind of document here.', { status: 422, fields: { kind: 'Choose a kind.' } })
}

/** D5: how many days a sign-off lasts: the document's own period, else its kind's setting; null for no review. */
export async function reviewDays(kind: DocumentKind, own: number | null): Promise<number | null> {
  if (own) return own
  if (!kind.reviewEvery) return null
  return Math.round((await useSetting(kind.reviewEvery as never) as number) / DAY)
}
