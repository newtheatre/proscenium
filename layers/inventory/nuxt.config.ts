// The inventory layer (module `inventory`). Its server code is found through the registry.
export default defineNuxtConfig({
  routeRules: {
    // Request kit is a side panel on Borrow kit (UX pass 3); the basket is chosen there.
    '/members/kit/request': { redirect: { to: '/members/kit', statusCode: 301 } },
  },
})
