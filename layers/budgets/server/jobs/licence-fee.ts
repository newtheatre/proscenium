// BC-18: a licence fee waits, deferring, until the production has an approved budget with a Rights line.
import { defineJob, first, type EventRow } from '#kit'
import { settleFee } from '../licence-fees'

export default defineJob<{ eventId: string }>(async (payload, unit, job) => {
  const row = await first<Omit<EventRow, 'payload'> & { payload: string }>('SELECT id, name, record_type AS recordType, record_id AS recordId, payload, announced_at AS announcedAt FROM core_events WHERE id = ?', payload.eventId)
  if (row && await settleFee(unit, { ...row, payload: JSON.parse(row.payload) }) === 'waiting') job.defer('budgets.licence-fee.no-budget')
})
