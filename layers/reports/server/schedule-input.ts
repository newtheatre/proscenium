// What a schedule names: its cadence, its day and time, its dates and who it goes to.
import { z } from 'zod'
import { SCHEDULE_CADENCES, SCHEDULE_PERIODS } from '../shared/schedules'
import { scopeParam } from './query'

const ACCOUNT = /^acc_[A-Za-z0-9]+$/ // not-policy: the shape of an account id

export const scheduleFields = z.object({
  scope: scopeParam.nullable().optional(),
  cadence: z.enum(SCHEDULE_CADENCES),
  onDay: z.number().int().nullable().optional(),
  sendAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), // not-policy: a 24-hour HH:MM
  periodRule: z.enum(SCHEDULE_PERIODS),
  recipients: z.array(z.string().regex(ACCOUNT)).min(1).max(50), // not-policy: a sane bound on one schedule's people
})
