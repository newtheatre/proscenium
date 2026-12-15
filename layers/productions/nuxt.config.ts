// The productions layer: a production's team, tasks, rights and show reports. Its server code is found through the registry.
export default defineNuxtConfig({
  routeRules: {
    // Set-up screens are tabs of the module's page in Admin; console staff are sent on to the console's settings window.
    '/console/programme/positions': { redirect: { to: '/admin/modules/productions/positions', statusCode: 301 } },
    '/console/programme/rights-holders': { redirect: { to: '/admin/modules/productions/rights-holders', statusCode: 301 } },
    '/console/programme/templates': { redirect: { to: '/admin/modules/productions/templates', statusCode: 301 } },
    '/console/programme/templates/**': { redirect: { to: '/admin/modules/productions/templates/**', statusCode: 301 } },
  },
})
