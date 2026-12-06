// The production build fits Workers Builds' heap only while @vitejs/plugin-vue drops its compiled
// components when a bundle ends (patches/). A version bump that leaves the patch behind fails here.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('the Vue plugin as installed', () => {
  it('forgets every compiled component once a production bundle ends', () => {
    const from = (pkg: string, require = createRequire(import.meta.url)) => createRequire(require.resolve(`${pkg}/package.json`))
    const vue = from('@nuxt/vite-builder', from('nuxt')).resolve('@vitejs/plugin-vue/package.json')
    const source = readFileSync(join(dirname(vue), 'dist/index.mjs'), 'utf8')
    expect(source).toMatch(/buildEnd\(\) \{\s*if \(options\.value\.devServer\) return;\s*cache\.clear\(\);\s*prevCache\.clear\(\);\s*clearScriptCache\(\);/)
  })
})
