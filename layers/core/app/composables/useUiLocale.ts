// Nuxt UI's locale for the theatre's language: it sets the order and clock of the date and time
// controls, the text direction, and the component library's own words ("Close", "No results").
// Words a person hears that Nuxt UI only has in its own catalogue go through t() here instead.
import en_gb from '@nuxt/ui/runtime/locale/en_gb.js'
import type { Locale, Messages } from '@nuxt/ui'

type Locales = Record<string, Locale<Messages> | undefined>

/** Nuxt UI's locale for a language; its 66 locales load only when a theatre's language is not British English. */
export async function useUiLocale() {
  const { t } = useT()
  const { data: settings } = usePublicSettings()
  const language = computed(() => ((settings.value?.['core.locale.language']?.value as string | undefined) || 'en-GB').toLowerCase())
  const { data: other } = await useAsyncData('core:ui-locale', async () => {
    if (language.value === 'en-gb') return null
    const all = await import('@nuxt/ui/locale') as unknown as Locales
    return all[language.value.replace(/-/g, '_')] ?? all[language.value.split('-')[0]!] ?? null
  }, { watch: [language] })
  return computed<Locale<Messages>>(() => {
    const base = other.value ?? en_gb
    // Each box of a code is "Digit 1 of 6" rather than Nuxt UI's "pin input 1 of 6". Left with its
    // placeholders, which Nuxt UI fills in.
    return { ...base, messages: { ...base.messages, pinInput: { ...base.messages.pinInput, input: t('core.ui.pin-input') } } }
  })
}
