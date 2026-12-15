// The words of one message: the theatre's own wording for the type if it has published some (C-31),
// else the shipped wording; or for a type that declares `content`, what its module's resolver
// answers at send time (N1). Values the resolver adds are always plain text.
import { usePoint } from '#kit'
import type { NotificationContent } from '../points/notification-content'
import type { MessageImage, VariableKind } from './render'
import { templateInUse } from './templates'

/** The parts of a notification type its words come from. */
interface WordedType {
  id: string
  variables: Record<string, VariableKind>
  wording?: Record<string, { subject: string, body: string, action?: string }>
  content?: string
}

export interface MessageWords {
  wording: { subject: string, body: string, action?: string }
  preheader?: string
  values: Record<string, string>
  kinds: Record<string, VariableKind>
  locale: string
  images?: Record<string, MessageImage>
  /** The theatre's published version the words came from; none for the shipped wording. */
  templateId?: string
}

/** The locale a type is written in for this person: their own, else the theatre's, else en-GB. A resolved type takes any. */
export function wordingLocale(type: WordedType, wanted: (string | null | undefined)[]): string {
  const found = wanted.find(l => !!l && (!!type.content || !!type.wording?.[l]))
  return found ?? 'en-GB'
}

/** The message's words for one recipient, or null when a resolver says what it was about has gone. */
export async function wordsFor(type: WordedType, module: string, input: { payload: Record<string, string>, accountId: string | null, locale: string }): Promise<MessageWords | null> {
  if (!type.content) {
    const locale = type.wording![input.locale] ? input.locale : 'en-GB'
    const own = await templateInUse(type.id, locale)
    const shipped = type.wording![locale]!
    const wording = own ? { subject: own.subject!, body: own.body!, action: own.action ?? shipped.action } : shipped
    return { wording, values: input.payload, kinds: type.variables, locale, templateId: own?.id }
  }
  const found = (await usePoint<NotificationContent>('core.notification-content')).find(c => c.id === type.content && c.module === module)
  if (!found) throw new Error(`${module} declares no notification content called ${type.content}`)
  const resolved = await found.value.resolve({ typeKey: type.id, ...input })
  if (!resolved) return null
  const added = resolved.values ?? {}
  return {
    wording: { subject: resolved.subject, body: resolved.body },
    preheader: resolved.preheader,
    values: { ...input.payload, ...added },
    kinds: { ...type.variables, ...Object.fromEntries(Object.keys(added).map(k => [k, 'text' as const])) },
    locale: input.locale,
    images: resolved.images,
  }
}
