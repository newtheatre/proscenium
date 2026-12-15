// C-33: the types that may wait for a person's daily or weekly round-up, as the modules declare them.
import { describe, expect, it } from 'vitest'
import { findModules, loadManifest } from '../../../../scripts/lib/load'

describe('round-ups (C-33)', () => {
  it('lets the types that can wait join one, and no reminder or call for cover', async () => {
    const joined: string[] = []
    for (const found of findModules()) {
      const manifest = await loadManifest(found)
      for (const type of manifest.contributes?.['core.notification-type'] ?? []) if (type.digest) joined.push(type.id)
    }
    expect(joined.sort()).toEqual([
      'bar.stock-item-low',
      'core.credit.added',
      'festival.plan-changed',
      'front-of-house.night-report-ready',
      'front-of-house.rota-published',
      'reports.scheduled-sent',
      'training.evidence-submitted',
      'training.record-awarded',
      'training.record-expiring',
    ])
  }, 60_000)
})
