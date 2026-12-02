// Sending a campaign (part 3, "Sending"): the start guard, the snapshot a page at a time, the
// hand-over a tranche at a time as one set each, and the sweep. Every job is safe to repeat: rows
// are guarded by their state and each recipient's notification by its dedupe key.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, useSetting, type UnitView } from '#kit'
import { deliveryCounts, emailReachability, notify, notifyAddresses } from '#modules/core'
import { audienceOf, campaignById, campaignProblems, type CampaignRow } from './campaigns'
import { audienceSource } from './sources'
import type { AudienceSubject } from './points/audience-source'
import type { CampaignResults } from '../shared/views'

const NOTICE_TYPE = { audience: 'communications.notice.audience', members: 'communications.notice.member' } as const
const SWEEP_BATCH = 20 // not-policy: campaigns one sweep looks at; the next sweep takes the rest
const ENDED = ['sent', 'failed', 'suppressed', 'skipped', 'bounced', 'complained'] as const

/** A recipient's key in core: a repeated job finds the notification already there and writes nothing. */
const recipientKey = (campaignId: string, recipientId: string) => `communications.campaign:${campaignId}:${recipientId}`

/** The five-minute task: a start job for each scheduled campaign that is due. */
export async function startDue(unit: UnitView): Promise<void> {
  const due = await all<{ id: string }>('SELECT id FROM communications_campaigns WHERE state = \'scheduled\' AND scheduled_for <= ? ORDER BY scheduled_for LIMIT ?', nowMs(), SWEEP_BATCH)
  for (const { id } of due) unit.enqueue('communications.start-campaign', { campaignId: id }, { dedupeKey: `start:${id}` })
}

/** Scheduled to preparing, once: the guard passes for one run only. A campaign failing its checks stays scheduled. */
export async function startCampaign(unit: UnitView, campaignId: string): Promise<void> {
  const row = await campaignById(campaignId)
  const now = nowMs()
  if (row.state !== 'scheduled' || (row.scheduled_for ?? Infinity) > now) return
  if ((await campaignProblems(row)).length) return
  unit.add(sql`UPDATE communications_campaigns SET state = 'preparing', started_at = ${now}, updated_at = ${now} WHERE id = ${campaignId} AND state = 'scheduled' AND scheduled_for <= ${now}`).expect(1)
  unit.audit({ action: 'state', record: ['communications.campaign', campaignId], detail: { to: 'preparing' } })
  unit.enqueue('communications.prepare-campaign', { campaignId, cursor: null, seen: 0 }, { dedupeKey: `prepare:${campaignId}:0` })
}

const isAccount = (s: AudienceSubject): s is { accountId: string } => 'accountId' in s

/** Steps 1 and 2: one page of the audience becomes recipient rows, numbered into tranches, the unreachable marked out. */
export async function prepareCampaign(unit: UnitView, payload: { campaignId: string, cursor: string | null, seen: number }): Promise<void> {
  const row = await campaignById(payload.campaignId)
  if (row.state !== 'preparing') return
  const [include] = audienceOf(row).include
  const page = await (await audienceSource(include!.source)).page(include!.params, payload.cursor)
  const size = await useSetting('communications.engine.tranche-size') as number
  const fallback = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  // A member's notice also reaches the inbox, so only the audience side's email-only notice leaves out the unreachable.
  const reach = row.side === 'audience' ? await emailReachability(page.subjects.filter(isAccount).map(s => s.accountId), row.side) : new Map()
  const rows = page.subjects.map((s, i) => {
    const out = isAccount(s) && reach.get(s.accountId)
    return { id: newId('crcp'), a: isAccount(s) ? s.accountId : null, e: isAccount(s) ? null : s.email, s: out ? 'excluded' : 'pending', r: out ? 'unreachable' : null, t: Math.floor((payload.seen + i) / size) }
  })
  const now = nowMs()
  if (rows.length) {
    unit.add(sql`INSERT INTO communications_campaign_recipients (id, campaign_id, account_id, email, locale, side, state, reason, tranche_no, created_at, updated_at)
      SELECT json_extract(value, '$.id'), ${row.id}, json_extract(value, '$.a'), json_extract(value, '$.e'),
             coalesce((SELECT locale FROM core_accounts WHERE id = json_extract(value, '$.a')), ${fallback}), ${row.side},
             json_extract(value, '$.s'), json_extract(value, '$.r'), json_extract(value, '$.t'), ${now}, ${now}
        FROM json_each(${JSON.stringify(rows)}) WHERE true ON CONFLICT DO NOTHING`)
  }
  unit.audit({ action: 'update', record: ['communications.campaign', row.id], detail: { recipients: rows.length } })
  const seen = payload.seen + rows.length
  if (page.next !== null) {
    unit.enqueue('communications.prepare-campaign', { campaignId: row.id, cursor: page.next, seen }, { dedupeKey: `prepare:${row.id}:${seen}` })
    return
  }
  snapshotDone(unit, row, seen)
}

/** The snapshot is complete: an address that is an account recipient's verified address is a duplicate; then sending starts. */
function snapshotDone(unit: UnitView, row: CampaignRow, total: number): void {
  const now = nowMs()
  unit.add(sql`UPDATE communications_campaign_recipients SET state = 'excluded', reason = 'duplicate', updated_at = ${now}
    WHERE campaign_id = ${row.id} AND state = 'pending' AND email IS NOT NULL AND lower(email) IN (
      SELECT lower(e.address) FROM communications_campaign_recipients r JOIN core_account_emails e ON e.account_id = r.account_id AND e.verified_at IS NOT NULL
       WHERE r.campaign_id = ${row.id})`)
  unit.add(sql`UPDATE communications_campaigns SET state = 'sending', updated_at = ${now},
      recipients_total = (SELECT count(*) FROM communications_campaign_recipients WHERE campaign_id = ${row.id}),
      excluded_count = (SELECT count(*) FROM communications_campaign_recipients WHERE campaign_id = ${row.id} AND state = 'excluded')
    WHERE id = ${row.id} AND state = 'preparing'`).expect(1)
  unit.audit({ action: 'state', record: ['communications.campaign', row.id], detail: { to: 'sending' } })
  unit.announce('communications.campaign.started', { campaignId: row.id, kind: row.kind, recipientsTotal: total }, { record: ['communications.campaign', row.id] })
  unit.enqueue('communications.hand-over', { campaignId: row.id, tranche: 0 }, { dedupeKey: `hand:${row.id}:0` })
}

/** Step 3: one tranche to core as one set, the rows marked handed in the same unit; the last one finishes the campaign. */
export async function handOver(unit: UnitView, payload: { campaignId: string, tranche: number }): Promise<void> {
  const row = await campaignById(payload.campaignId)
  if (row.state !== 'sending') return
  const pending = await all<{ id: string, account_id: string | null, email: string | null, locale: string }>(
    'SELECT id, account_id, email, locale FROM communications_campaign_recipients WHERE campaign_id = ? AND state = \'pending\' AND tranche_no = ?', row.id, payload.tranche)
  const type = NOTICE_TYPE[row.side]
  const record = ['communications.campaign', row.id] as const
  const accounts = pending.filter(r => r.account_id)
  if (accounts.length)
    await notify(unit, type, { to: accounts.map(r => ({ accountId: r.account_id!, dedupeKey: recipientKey(row.id, r.id) })), variables: { campaign: row.id }, subject: record, senderKey: row.sender_key ?? undefined })
  const addresses = pending.filter(r => r.email)
  if (addresses.length)
    await notifyAddresses(unit, type, { to: addresses.map(r => ({ address: r.email!, locale: r.locale, dedupeKey: recipientKey(row.id, r.id) })), variables: { campaign: row.id }, record, senderKey: row.sender_key ?? undefined })
  const now = nowMs()
  if (pending.length) {
    unit.add(sql`UPDATE communications_campaign_recipients SET state = 'handed', handed_at = ${now}, updated_at = ${now} WHERE id IN (SELECT value FROM json_each(${JSON.stringify(pending.map(r => r.id))})) AND state = 'pending'`)
      // A cancel since the read excluded these rows: the whole unit, notifications included, rolls back.
      .expect(pending.length, { code: 'communications.campaign.not-in-progress', reason: 'The campaign stopped while this tranche was being handed over.' })
    unit.add(sql`UPDATE communications_campaigns SET updated_at = ${now}, handed_count = (SELECT count(*) FROM communications_campaign_recipients WHERE campaign_id = ${row.id} AND state = 'handed') WHERE id = ${row.id}`)
  }
  unit.audit({ action: 'update', record, detail: { tranche: payload.tranche, handed: pending.length } })
  const next = await first<{ t: number | null }>('SELECT min(tranche_no) AS t FROM communications_campaign_recipients WHERE campaign_id = ? AND state = \'pending\' AND tranche_no > ?', row.id, payload.tranche)
  if (next?.t !== null && next?.t !== undefined) unit.enqueue('communications.hand-over', { campaignId: row.id, tranche: next.t }, { dedupeKey: `hand:${row.id}:${next.t}` })
  else await finish(unit, row, pending.length)
}

/** Step 5: nothing left pending, so the campaign is sent, and whoever sent it is told. */
async function finish(unit: UnitView, row: CampaignRow, justHanded = 0): Promise<void> {
  const handed = row.handed_count + justHanded
  const now = nowMs()
  unit.add(sql`UPDATE communications_campaigns SET state = 'sent', finished_at = ${now}, updated_at = ${now}
    WHERE id = ${row.id} AND state = 'sending' AND NOT EXISTS (SELECT 1 FROM communications_campaign_recipients WHERE campaign_id = ${row.id} AND state = 'pending')`).expect(1)
  unit.audit({ action: 'state', record: ['communications.campaign', row.id], detail: { to: 'sent' } })
  unit.announce('communications.campaign.sent', { campaignId: row.id, kind: row.kind, handed }, { record: ['communications.campaign', row.id] })
  if (row.sent_by)
    await notify(unit, 'communications.campaign.finished', { to: row.sent_by, variables: { name: row.name, count: String(handed), campaign: row.id }, dedupeKey: `finished:${row.id}` })
}

/** The sweep: finishes a campaign left with nothing pending, re-queues a tranche whose job died, and copies final counts. */
export async function sweepCampaigns(unit: UnitView): Promise<void> {
  const sending = await all<{ id: string, t: number | null }>(`SELECT c.id, (SELECT min(tranche_no) FROM communications_campaign_recipients r WHERE r.campaign_id = c.id AND r.state = 'pending') AS t
    FROM communications_campaigns c WHERE c.state = 'sending' ORDER BY c.updated_at LIMIT ?`, SWEEP_BATCH)
  for (const { id, t } of sending) {
    // The key makes this a no-op while that tranche's job is still waiting or running.
    if (t !== null) unit.enqueue('communications.hand-over', { campaignId: id, tranche: t }, { dedupeKey: `hand:${id}:${t}` })
    else await finish(unit, await campaignById(id))
  }
  const resultsAfter = await useSetting('communications.engine.results-after') as number
  const done = await all<{ id: string, finished_at: number }>('SELECT id, finished_at FROM communications_campaigns WHERE state IN (\'sent\', \'cancelled\') AND result IS NULL ORDER BY finished_at LIMIT ?', SWEEP_BATCH)
  for (const { id, finished_at } of done) {
    const results = await liveResults(await campaignById(id))
    const settled = Object.entries(results.deliveries).every(([state]) => (ENDED as readonly string[]).includes(state))
    if (!settled && finished_at + resultsAfter * 1000 >= nowMs()) continue // not-policy: seconds to milliseconds
    unit.add(sql`UPDATE communications_campaigns SET result = ${JSON.stringify(results)} WHERE id = ${id} AND result IS NULL`)
    unit.audit({ action: 'update', record: ['communications.campaign', id], detail: { result: 'kept' } })
  }
}

/** COM-17: handed over, excluded by reason and core's delivery counts, live until the final ones are copied. */
async function liveResults(row: CampaignRow): Promise<CampaignResults> {
  const excluded = await all<{ reason: string, n: number }>('SELECT reason, count(*) AS n FROM communications_campaign_recipients WHERE campaign_id = ? AND state = \'excluded\' GROUP BY reason', row.id)
  return { handed: row.handed_count, excluded: Object.fromEntries(excluded.map(e => [e.reason, e.n])), deliveries: await deliveryCounts(['communications.campaign', row.id]) as Record<string, number> }
}

export async function campaignResults(row: CampaignRow): Promise<CampaignResults & { final: boolean }> {
  return row.result ? { ...JSON.parse(row.result) as CampaignResults, final: true } : { ...await liveResults(row), final: false }
}
