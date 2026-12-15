// A forwarded report's link opens from the queue, so it must be a web address and never run script.
import { describe, expect, it } from 'vitest'
import { triageInput } from '../../server/feedback'

describe('a forwarded report\'s link', () => {
  it('takes a web address', () => {
    expect(triageInput.safeParse({ to: 'forwarded', forwardedRef: 'https://github.com/theatre/site/issues/1' }).success).toBe(true)
  })

  it('refuses an address that would run script or carry a page of its own', () => {
    for (const forwardedRef of ['javascript:alert(1)', 'data:text/html,hello', 'vbscript:msgbox'])
      expect(triageInput.safeParse({ to: 'forwarded', forwardedRef }).success).toBe(false)
  })
})
