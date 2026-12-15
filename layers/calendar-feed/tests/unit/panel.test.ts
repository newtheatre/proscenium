// The calendar address on My account (C-70, CF1): shown on first ask, replaced only once confirmed
// since the old address stops at once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useCalendarFeed } from '../../app/composables/useCalendarFeed'

let confirmed = true
let app: ReturnType<typeof stubApp>
beforeEach(() => {
  app = stubApp(null)
  confirmed = true
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => confirmed }))
  vi.stubGlobal('useAct', () => async (path: string) => {
    app.calls.push({ path })
    return { url: path.endsWith('/reset') ? 'https://x/calendar/new.ics' : 'https://x/calendar/old.ics' }
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('useCalendarFeed', () => {
  it('shows the address, and makes a new one only once confirmed', async () => {
    const feed = useCalendarFeed()
    await feed.show()
    expect(feed.address.value).toBe('https://x/calendar/old.ics')
    confirmed = false
    await feed.reset()
    expect(app.calls.map(c => c.path)).toEqual(['/api/calendar-feed/me'])
    confirmed = true
    await feed.reset()
    expect(feed.address.value).toBe('https://x/calendar/new.ics')
    expect(app.toasts.map(x => x.title)).toEqual(['calendar-feed.panel.reset-done'])
  })

  it('offers the address to subscribe to in one press, in a calendar app or in Google Calendar', async () => {
    const feed = useCalendarFeed()
    expect(feed.subscribe.value).toBeNull()
    await feed.show()
    expect(feed.subscribe.value).toBe('webcal://x/calendar/old.ics')
    expect(feed.google.value).toBe('https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fx%2Fcalendar%2Fold.ics')
  })

  it('keeps a refusal to show until the next ask, which clears it', async () => {
    let refuse = true
    vi.stubGlobal('useAct', () => async () => {
      if (refuse) throw { reason: 'Not now' }
      return { url: 'https://x/calendar/old.ics' }
    })
    const feed = useCalendarFeed()
    await feed.show()
    expect([feed.address.value, feed.refusal.value]).toEqual([null, { reason: 'Not now' }])
    refuse = false
    await feed.show()
    expect([feed.address.value, feed.refusal.value]).toEqual(['https://x/calendar/old.ics', null])
  })
})
