// The preview a person writing a message sees (N1): the same renderer, brand, name and footer the
// send job uses, so what is shown is what is sent, in email, plain text and the inbox.
import { refuse, siteUrl, useContext, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { brandTokens } from '../brand/theme'
import { render, type MessageImage, type Rendered, type RenderOptions, type VariableKind } from './render'
import { theatreName } from './send'
import { actionFor } from './deliver'
import { notify } from './notify'
import { editableType, sampleValues, type Words } from './templates'

export async function previewMessage(words: { subject: string, body: string, preheader?: string, images?: Record<string, MessageImage> }, values: Record<string, string> = {}, locale = 'en-GB', typed?: { kinds: Record<string, VariableKind>, action: RenderOptions['action'] }): Promise<Rendered> {
  const brand = await brandTokens()
  const theatre = await theatreName((await useSetting('core.notifications.sending-domain') as string | null) ?? 'The theatre')
  const footer = await useSetting('core.notifications.email-footer') as string | null
  const kinds = typed?.kinds ?? Object.fromEntries(Object.keys(values).map(k => [k, 'text' as const]))
  return render(words, { values, kinds, accent: brand.light.link, dark: brand.dark, lang: locale, theatre, footer, preheader: words.preheader, images: words.images, action: typed?.action })
}

/** The words as typed, drawn as the send job would draw them, with sample values on the site's address. Writes nothing. */
export async function previewTemplate(typeKey: string, words: Words, requestOrigin: string): Promise<Rendered> {
  const { type, locale } = await editableType(typeKey)
  const origin = await siteUrl('/').then(url => url.slice(0, -1), () => requestOrigin)
  const values = sampleValues(type.variables, origin)
  const wording = { ...words, action: words.action ?? type.wording![locale]!.action }
  const action = await actionFor(type, { ...wording, locale, values, origin })
  return previewMessage(wording, values, locale, { kinds: type.variables, action })
}

/** "Send me a test" (C-31): the message as its draft stands, to the person pressing the button only. */
export async function sendTemplateTest(unit: UnitView, typeKey: string): Promise<void> {
  await editableType(typeKey)
  const accountId = useContext().actor.accountId ?? refuse('core.access.signed-out', 'Sign in to send yourself a test.', { status: 401 })
  await notify(unit, 'core.template.test', { to: accountId, variables: { type: typeKey } })
}
