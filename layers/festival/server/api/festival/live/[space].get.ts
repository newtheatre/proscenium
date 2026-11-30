// L2: one space's sheet for the current festival's day, read again while open (VD-2 to VD-5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute, nowMs, useSetting } from '#kit'
import { current, dayFrom, operatingToday } from '../../../control'
import { sheetOf } from '../../../sheets'

const SECOND = 1000 // not-policy: milliseconds in a second

export default defineRoute({ ability: 'festival.sheet.view', rateLimit: 'default' }, async (event, { actor }) => {
  const at = nowMs()
  const today = await operatingToday(at)
  const f = await current(today)
  const day = f ? await dayFrom(f, today) : null
  const refreshMs = Number(await useSetting('festival.control.refresh')) * SECOND
  if (!f || !day) return { sheet: null, running: false, readAt: at, refreshMs }
  const sheet = await sheetOf(actor, f, getRouterParam(event, 'space', { decode: true }) ?? '', day)
  return { sheet, running: day === today, readAt: at, refreshMs }
})
