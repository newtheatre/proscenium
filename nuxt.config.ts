// The public site for Proscenium: prerendered to static files and served by a Worker's static assets.
export default defineNuxtConfig({
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2026-11-01',
  devtools: { enabled: false },
  app: {
    head: {
      htmlAttrs: { lang: 'en-GB' },
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },
  icon: { serverBundle: 'local', clientBundle: { scan: true } },
  nitro: { prerender: { routes: ['/'], crawlLinks: true } },
})
