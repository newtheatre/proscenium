// A page carries only the words it shows: the browser fetches the modules the server render used
// before it hydrates, and every other module's once the page is up or before it moves on.
const files = import.meta.glob<Record<string, string>>([
  '../../../*/i18n/en-GB.json',
  '../../../*/i18n/en-GB/*.json',
  '../../../../site/layers/*/i18n/en-GB.json',
  '../../../../site/layers/*/i18n/en-GB/*.json',
], { import: 'default' })

export default defineNuxtPlugin({
  name: 'core:catalogues',
  enforce: 'pre',
  async setup(nuxtApp) {
    const { load } = catalogueLoader(files, addMessages)
    const every = () => load().catch(() => undefined)
    await load(nuxtApp.payload.catalogues).catch(() => undefined)
    onNuxtReady(every)
    addRouteMiddleware('core:catalogues', async () => {
      if (!nuxtApp.isHydrating) await every()
    }, { global: true })
  },
})
