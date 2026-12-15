// Worker startup (WSAF finding 5): background handlers load on first run, and the generated registry skips re-parsing data contributions.
import { describe, expect, it } from 'vitest'
import { loadHandler } from '../../layers/core/kit/handlers'

describe('loadHandler', () => {
  it('returns a handler held directly, and loads one held lazily only when asked', async () => {
    const direct = () => 'direct'
    expect(await loadHandler(direct)).toBe(direct)
    let loaded = 0
    const lazy = {
      load: async () => {
        loaded++
        return { default: () => 'lazy' }
      },
    }
    expect(loaded).toBe(0)
    const handler = await loadHandler<() => string>(lazy)
    expect(loaded).toBe(1)
    expect(handler!()).toBe('lazy')
    expect(await loadHandler(undefined)).toBeUndefined()
  })
})
