// A schedule as the Schedules list and its dialog see it (REP-14 to REP-16).
import type { PeriodRule, Words } from './reports'

export const SCHEDULE_CADENCES = ['weekly', 'monthly', 'season-end', 'committee-year-end'] as const
export type ScheduleCadence = typeof SCHEDULE_CADENCES[number]
export const SCHEDULE_PERIODS = ['scope', 'last-week', 'last-month', 'committee-year', 'last-committee-year'] as const satisfies readonly PeriodRule[]

export interface ScheduleListed {
  id: string
  report: { id: string, name: Words }
  scope: string | null
  cadence: ScheduleCadence
  onDay: number | null
  sendAt: string
  periodRule: typeof SCHEDULE_PERIODS[number]
  recipients: { accountId: string, name: string }[]
  owner: { accountId: string, name: string, me: boolean }
  state: 'active' | 'paused' | 'ended'
  pausedReason: 'by-person' | 'owner-lost-ability' | 'failed-three-times' | 'report-archived' | 'no-recipients' | null
  nextDueAt: number | null
  mayManage: boolean
}

export interface SchedulesAnswer { schedules: ScheduleListed[], mayManageAll: boolean, sendAt: string, me: string }
