// The preview a person writing a message sees (N1): the same renderer, brand, name and footer the
// send job uses, so what is shown is what is sent, in email, plain text and the inbox.
import { useSetting } from '#kit'
import { brandTokens } from '../brand/theme'
import { render, type MessageImage, type Rendered } from './render'
import { theatreName } from './send'

export async function previewMessage(words: { subject: string, body: string, preheader?: string, images?: Record<string, MessageImage> }, values: Record<string, string> = {}, locale = 'en-GB'): Promise<Rendered> {
  const brand = await brandTokens()
  const theatre = await theatreName((await useSetting('core.notifications.sending-domain') as string | null) ?? 'The theatre')
  const footer = await useSetting('core.notifications.email-footer') as string | null
  const kinds = Object.fromEntries(Object.keys(values).map(k => [k, 'text' as const]))
  return render(words, { values, kinds, accent: brand.light.link, dark: brand.dark, lang: locale, theatre, footer, preheader: words.preheader, images: words.images })
}
