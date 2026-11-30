// EL-22: one page of a notice to an electorate; the next page is its own job.
import { defineJob } from '#kit'
import { sendNotices } from '../notices'
import type { NoticePage } from '../notice-kinds'

export default defineJob<NoticePage>(async (payload, unit) => {
  await sendNotices(unit, payload)
})
