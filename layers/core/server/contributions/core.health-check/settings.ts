// Health: stored settings an update has since narrowed (R3). Each reads as its default until an
// administrator saves a value its declaration allows.
import { settingsOutOfBounds } from '#kit/settings-store'
import type { HealthCheck } from '../../points/health-check'

export default {
  async check() {
    const found = await settingsOutOfBounds()
    if (!found.length) return { state: 'ok', sentence: 'Every changed setting is within what its declaration allows.' }
    const list = found.map(f => `${f.key} (${f.reason})`).join('; ')
    return {
      state: 'warning',
      sentence: `${found.length === 1 ? '1 setting holds a value' : `${found.length} settings hold values`} an update no longer allows, so ${found.length === 1 ? 'it reads' : 'they read'} as the default: ${list}.`,
      remedy: 'Find each with the settings search in Admin, then save a value within its limits or reset it to the default.',
    }
  },
} satisfies HealthCheck
