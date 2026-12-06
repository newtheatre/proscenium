// A saved toast's next step: an outlined action that stays as long as an Undo would.
import { describe, expect, it } from 'vitest'
import { nextStepToast } from '../../app/utils/next-step'

describe('nextStepToast', () => {
  it('gives a toast its action and an Undo\'s ten seconds, or nothing', () => {
    expect(nextStepToast({ label: 'Print 3 labels', to: '/labels?items=a,b,c', icon: 'i-lucide-printer' })).toEqual({
      duration: 10_000, actions: [{ label: 'Print 3 labels', to: '/labels?items=a,b,c', icon: 'i-lucide-printer', color: 'neutral', variant: 'outline' }],
    })
    expect(nextStepToast(undefined)).toEqual({})
  })
})
