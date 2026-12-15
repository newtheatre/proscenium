// What Check and pay tells a buyer about the access scheme (BO-19, Matt 1 December 2026): a member who
// shares with front of house on the night is told so; anyone else is pointed to the application.
import { describe, expect, it } from 'vitest'
import { accessAtCheckout, ON_THE_NIGHT } from '../../app/utils/accessAtCheckout'

const shared = (on: boolean) => [{ id: ON_THE_NIGHT, on }]

describe('the access scheme at Check and pay', () => {
  it('says nothing while the scheme is off', () => {
    expect(accessAtCheckout({ enabled: false, status: 'accepted', sharing: shared(true) })).toBeNull()
  })

  it('points anyone not on the scheme to the application', () => {
    expect(accessAtCheckout({ enabled: true })).toBe('apply')
    expect(accessAtCheckout({ enabled: true, status: null, sharing: [] })).toBe('apply')
    expect(accessAtCheckout({ enabled: true, status: 'rejected', sharing: [] })).toBe('apply')
  })

  it('points someone whose application is waiting to where it stands', () => {
    expect(accessAtCheckout({ enabled: true, status: 'submitted', sharing: [] })).toBe('waiting')
    expect(accessAtCheckout({ enabled: true, status: 'more-info', sharing: [] })).toBe('waiting')
  })

  it('tells a member whether front of house will see their kinds of help on the night', () => {
    expect(accessAtCheckout({ enabled: true, status: 'accepted', sharing: shared(true) })).toBe('shared')
    expect(accessAtCheckout({ enabled: true, status: 'accepted', sharing: shared(false) })).toBe('not-shared')
    expect(accessAtCheckout({ enabled: true, status: 'accepted', sharing: [] })).toBe('not-shared')
  })
})
