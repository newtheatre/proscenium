// The governance layer: bodies, posts, terms of office and the paperwork around them. Its server code is found through the registry.
export default defineNuxtConfig({
  routeRules: {
    // A body's settings are a side panel on Committee; its page is gone.
    '/console/governance/bodies/**': { redirect: { to: '/console/governance', statusCode: 301 } },
  },
})
