// The server holds every catalogue, and lists in the payload each module whose keys a render used,
// so the browser fetches only those before it hydrates (plugins/catalogues.client.ts).
const catalogues = import.meta.glob<Record<string, string>>([
  '../../../*/i18n/en-GB.json',
  '../../../*/i18n/en-GB/*.json',
  '../../../../site/layers/*/i18n/en-GB.json',
  '../../../../site/layers/*/i18n/en-GB/*.json',
], { eager: true, import: 'default' })
for (const catalogue of Object.values(catalogues)) addMessages(catalogue)

export default defineNuxtPlugin({
  name: 'core:catalogues',
  enforce: 'pre',
  setup(nuxtApp) {
    nuxtApp.payload.catalogues = ['core']
    watchLookups((module) => {
      const used = tryUseNuxtApp()?.payload.catalogues
      if (used && module && !used.includes(module)) used.push(module)
    })
  },
})

declare module '#app' {
  interface NuxtPayload {
    /** The modules whose words the server render used, so the browser fetches those first. */
    catalogues?: string[]
  }
}
