// A till panel (payments.desk-basket) and a checkout extra (payments.checkout-extra) name their
// components, resolved by name: so every layer's `app/till-panels` and `app/checkout-extras` folders
// are registered globally, by file name, as core does for its account sections and home cards.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { addComponentsDir, defineNuxtModule } from '@nuxt/kit'

export default defineNuxtModule({
  meta: { name: 'proscenium-till-panels' },
  setup(_options, nuxt) {
    for (const layer of nuxt.options._layers) {
      for (const folder of ['till-panels', 'checkout-extras']) {
        const path = join(layer.config.srcDir ?? layer.cwd, folder)
        if (existsSync(path)) addComponentsDir({ path, global: true, pathPrefix: false })
      }
    }
  },
})
