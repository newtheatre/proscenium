// The training layer (module `training`). Its server code is found through the registry.
export default defineNuxtConfig({
  routeRules: {
    // Set-up screens are tabs of the module's page in Admin; console staff are sent on to the console's settings window.
    '/console/training/competencies': { redirect: { to: '/admin/modules/training/competencies', statusCode: 301 } },
    '/console/training/competencies/**': { redirect: { to: '/admin/modules/training/competencies/**', statusCode: 301 } },
  },
})
