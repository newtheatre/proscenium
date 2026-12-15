// feedback-drops-query-string (test plan, feedback): a report keeps the page's path, never its query.
import { describe, expect, it } from 'vitest'
import { pathOnly } from '../../server/feedback'

describe('a report\'s page path', () => {
  it('drops the query string and the fragment', () => {
    expect(pathOnly('/console/orders?email=a@b')).toBe('/console/orders')
    expect(pathOnly('/console/people/acc_1#notes')).toBe('/console/people/acc_1')
    expect(pathOnly('?only=query')).toBe('/')
  })
})
