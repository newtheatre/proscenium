// A navigation that is stopped (a leave guard's Go back, a practice page fenced off) ends before
// appearance.global.ts sets its mode, and the colour-mode module would then drop the page's own mode.
export default defineNuxtPlugin({
  name: 'core:appearance-kept',
  enforce: 'pre',
  setup() {
    useRouter().afterEach((to, from, failure) => {
      if (failure) to.meta.colorMode = from.meta.colorMode
    })
  },
})
