// A call's heading names its kind once when the title only repeats it.
import { describe, expect, it } from 'vitest'
import { callHeading } from '../../app/utils/callHeading'

describe('callHeading', () => {
  it('joins the kind and a title that says more', () => {
    expect(callHeading('Rehearsal', 'Act 1 blocking')).toBe('Rehearsal: Act 1 blocking')
    expect(callHeading('Rehearsal', 'Act 1 blocking', ', ')).toBe('Rehearsal, Act 1 blocking')
  })
  it('is the kind alone with no title, or one that repeats it', () => {
    expect(callHeading('Read-through', null)).toBe('Read-through')
    expect(callHeading('Read-through', ' read-through ')).toBe('Read-through')
  })
})
