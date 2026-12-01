// Every email's wording, as the modules declare it: nothing a reader would see as markup or escapes.
import { describe, expect, it } from 'vitest'
import { findModules, loadManifest } from '../../../../scripts/lib/load'

describe('notification wording', () => {
  it('has no escaped line breaks a reader would see as \\n (EM-2)', async () => {
    const problems: string[] = []
    for (const found of findModules()) {
      const manifest = await loadManifest(found)
      for (const type of manifest.contributes?.['core.notification-type'] ?? []) {
        for (const [locale, wording] of Object.entries((type.wording ?? {}) as Record<string, { subject: string, body: string }>)) {
          if (/\\[nr]/.test(wording.body) || /\\[nr]/.test(wording.subject)) problems.push(`${type.id} (${locale})`)
        }
      }
    }
    expect(problems).toEqual([])
  }, 60_000)

  it('says a sign-in code works only in the browser that asked for it (ID-10)', async () => {
    const core = findModules().find(m => m.root.endsWith('/core'))!
    const manifest = await loadManifest(core)
    const type = (manifest.contributes?.['core.notification-type'] ?? []).find(t => t.id === 'core.sign-in-link')!
    const { body } = (type.wording as Record<string, { body: string }>)['en-GB']!
    expect(body).not.toMatch(/any device/)
    expect(body).toMatch(/same browser/)
  })
})
