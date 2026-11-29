// Records and counts that Availability, Inventory, Rehearsals and Spaces give the kit: a record that is
// gone resolves to nothing rather than failing, and a person with nothing waiting counts nought.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit } from '#kit'
import { inContext, person, setModule } from './helpers'
import findRecord from '../../layers/availability/server/contributions/core.record-resolver/find'
import meetingRecord from '../../layers/availability/server/contributions/core.record-resolver/meeting'
import requestRecord from '../../layers/availability/server/contributions/core.record-resolver/request'
import kindRecord from '../../layers/inventory/server/contributions/core.record-resolver/inspection-kind'
import locationRecord from '../../layers/inventory/server/contributions/core.record-resolver/location'
import reportRecord from '../../layers/rehearsals/server/contributions/core.record-resolver/report'
import purposeRecord from '../../layers/spaces/server/contributions/core.record-resolver/purpose'
import actionsCount from '../../layers/rehearsals/server/contributions/core.count/actions'
import mineCount from '../../layers/rehearsals/server/contributions/core.count/mine'
import waitingCount from '../../layers/spaces/server/contributions/core.count/requests-waiting'
import remindLoans from '../../layers/inventory/server/tasks/remind-loans'
import remindInspections from '../../layers/inventory/server/tasks/remind-inspections'
import sweepRetention from '../../layers/inventory/server/tasks/sweep-retention'
import sweepCalls from '../../layers/rehearsals/server/tasks/sweep-calls'
import sweepRequests from '../../layers/availability/server/tasks/sweep-requests'
import availabilityReminders from '../../layers/availability/server/tasks/send-reminders'
import calendarSync from '../../layers/availability/server/tasks/calendar-sync'
import spacesReminders from '../../layers/spaces/server/tasks/send-reminders'
import sweepBookings from '../../layers/spaces/server/tasks/sweep-bookings'

beforeAll(async () => {
  for (const id of ['spaces', 'productions', 'availability', 'inventory', 'rehearsals']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

describe('lane C records and counts', () => {
  it('resolves a record that is not there to nothing', async () => {
    const resolvers = [findRecord, meetingRecord, requestRecord, kindRecord, locationRecord, reportRecord, purposeRecord]
    expect(await inContext(() => Promise.all(resolvers.map(r => r.resolve('gone_1'))))).toEqual(resolvers.map(() => null))
  })

  it('counts nought for someone with no calls, actions or requests to decide', async () => {
    const someone = person([])
    const counts = await inContext(() => Promise.all([actionsCount, mineCount, waitingCount].map(c => c.value(someone))), someone)
    expect(counts).toEqual([0, 0, 0])
  })

  it('runs each scheduled task on a quiet day without failing', async () => {
    const tasks = [remindLoans, remindInspections, sweepRetention, sweepCalls, sweepRequests, availabilityReminders, calendarSync, spacesReminders, sweepBookings]
    for (const task of tasks) {
      await expect(inContext(async () => {
        const unit = createUnit()
        await (task as unknown as (unit: unknown) => Promise<void>)(unit.view())
        await unit.commit()
      })).resolves.toBeUndefined()
    }
  })
})
