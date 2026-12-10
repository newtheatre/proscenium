// Spaces' steps on "Get your theatre ready" are optional (05-interface, week review ruling 17): a
// theatre may switch Spaces on and book nothing yet without steps left to do.
import { describe, expect, it } from 'vitest'
import bookables from '../../server/contributions/core.setup-step/bookables'
import purposes from '../../server/contributions/core.setup-step/purposes'

describe('the setup steps', () => {
  it('are not required', () => {
    expect(bookables.required).toBe(false)
    expect(purposes.required).toBe(false)
  })
})
