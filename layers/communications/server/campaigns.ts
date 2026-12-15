// Campaigns while a person holds them (part 3): a notice is made as a draft to one audience source
// that allows notices, edited, then sent now or at a time; it can be unscheduled before it starts
// and cancelled after. Sent and cancelled are final.
import { sql } from 'drizzle-orm'
import { all, can, newId, nowMs, refuse, requireAbility, useDb, usePoint, type Actor, type UnitView } from '#kit'
import { canSendEmail, notify, previewMessage } from '#modules/core'
import type { RecordResolver } from '#modules/core'
import { contentProblems, withFields, type ContentProblem } from '../shared/content'
import type { Side } from '../shared/codes'
import type { CampaignView, NoticeLine, NoticePreview, NoticesAbout } from '../shared/views'
import type { CampaignChangeInput, NoticeInput } from './inputs'
import { withImages } from './images'
import { audienceSource, audienceSources, checkParams, sideOfSource } from './sources'
import type { AudienceParams, AudienceSource } from './points/audience-source'

export type CampaignState = 'draft' | 'in-review' | 'scheduled' | 'preparing' | 'sending' | 'paused' | 'sent' | 'cancelled'

export interface CampaignRow {
  id: string
  kind: 'mailing' | 'notice'
  side: Side
  name: string
  audience: string
  about_type: string | null
  about_id: string | null
  reason: string | null
  subject: string | null
  preheader: string | null
  body: string | null
  sender_key: string | null
  state: CampaignState
  scheduled_for: number | null
  created_by: string | null
  sent_by: string | null
  started_at: number | null
  finished_at: number | null
  recipients_total: number
  handed_count: number
  excluded_count: number
  result: string | null
}

export interface Audience { include: { source: string, params: AudienceParams }[], exclude: { source: string, params: AudienceParams }[] }

export type CampaignProblem = ContentProblem | 'reason' | 'source-unavailable' | 'source-not-for-notices'

export async function campaignById(id: string): Promise<CampaignRow> {
  const row = (await useDb().all<CampaignRow>(sql`SELECT * FROM communications_campaigns WHERE id = ${id}`))[0]
  if (!row) refuse('core.not-found', 'There is no such campaign.', { status: 404 })
  return row
}

export const audienceOf = (row: CampaignRow): Audience => JSON.parse(row.audience) as Audience

/** The record a source's parameters name, which is what a notice is about and where its ability is checked. */
function aboutOf(parameters: Record<string, { kind: string, type?: string }>, params: AudienceParams): { type: string, id: string } | null {
  const named = Object.entries(parameters).find(([name, p]) => p.kind === 'record' && params[name] !== undefined)
  return named ? { type: named[1].type!, id: String(params[named[0]]) } : null
}

/** The source's own ability, on the record its parameters name when it names one (part 6, "Scope"). */
async function requireSourceAbility(actor: Actor, source: AudienceSource, params: AudienceParams): Promise<void> {
  const on = source.abilityOn ? params[source.abilityOn] : undefined
  const type = source.abilityOn ? source.parameters[source.abilityOn] : undefined
  await requireAbility(actor, source.ability as never, on !== undefined && type?.kind === 'record' ? [type.type, String(on)] : undefined)
}

/** COM-20: a notice may use a source only if the sender may use the source on its record too. */
async function noticeSource(actor: Actor, key: string, given: AudienceParams) {
  const source = await audienceSource(key)
  if (!source.notices) refuse('communications.notice.source', 'A notice goes only to people who booked or signed up for something.', { status: 422 })
  const params = checkParams(source, given)
  await requireSourceAbility(actor, source, params)
  return { source, params }
}

/** Whoever changes, tests, schedules, unschedules or deletes a notice needs its sources' abilities too; cancelling does not (ruling 14). */
export async function requireNoticeSource(actor: Actor, row: CampaignRow): Promise<void> {
  if (row.kind !== 'notice') return
  for (const { source, params } of audienceOf(row).include) await requireSourceAbility(actor, await audienceSource(source), params)
}

/** S5's first step: a draft notice to one source. */
export async function createNotice(unit: UnitView, actor: Actor, input: NoticeInput): Promise<string> {
  const { source, params } = await noticeSource(actor, input.source, input.params)
  const side = await sideOfSource(source, params)
  const about = aboutOf(source.parameters, params)
  const id = newId('cam')
  const audience: Audience = { include: [{ source: source.key, params }], exclude: [] }
  const channels = side === 'members' ? ['email', 'inbox'] : ['email']
  unit.add(sql`INSERT INTO communications_campaigns (id, kind, side, name, audience, about_type, about_id, reason, channels, state, created_by, created_at, updated_at)
    VALUES (${id}, 'notice', ${side}, ${input.name}, ${JSON.stringify(audience)}, ${about?.type ?? null}, ${about?.id ?? null}, ${input.reason}, ${JSON.stringify(channels)}, 'draft', ${actor.accountId ?? null}, ${nowMs()}, ${nowMs()})`)
  unit.audit({ action: 'create', record: ['communications.campaign', id], detail: { kind: 'notice', source: source.key, reason: input.reason } })
  return id
}

/** A draft's words. Anything but a draft is frozen, so a typo after sending is fixed by a second notice. */
export async function changeDraft(unit: UnitView, actor: Actor, id: string, input: CampaignChangeInput): Promise<void> {
  const row = await campaignById(id)
  await requireNoticeSource(actor, row)
  const next = { name: row.name, subject: row.subject, preheader: row.preheader, body: row.body, reason: row.reason, ...input }
  unit.add(sql`UPDATE communications_campaigns SET name = ${next.name}, subject = ${next.subject || null}, preheader = ${next.preheader || null}, body = ${next.body || null}, reason = ${next.reason}, updated_at = ${nowMs()}
    WHERE id = ${id} AND state = 'draft'`)
    .expect(1, { code: 'communications.campaign.frozen', reason: 'Only a draft can be changed.', remedy: 'Once a notice has gone, send another to correct it.' })
  unit.audit({ action: 'update', record: ['communications.campaign', id], detail: { fields: Object.keys(input) } })
}

/** A draft that was never scheduled can be deleted. */
export async function deleteDraft(unit: UnitView, actor: Actor, id: string): Promise<void> {
  await requireNoticeSource(actor, await campaignById(id))
  unit.add(sql`DELETE FROM communications_campaigns WHERE id = ${id} AND state = 'draft' AND scheduled_for IS NULL`)
    .expect(1, { code: 'communications.campaign.not-deletable', reason: 'Only a draft that was never scheduled can be deleted.' })
  unit.audit({ action: 'delete', record: ['communications.campaign', id] })
}

/** The checks on the words alone, with the image blocks checked against the campaign's own images. */
async function wordsProblems(id: string | null, subject: string | null, body: string | null): Promise<ContentProblem[]> {
  const problems = contentProblems(subject, body)
  if (problems.includes('image') || !body) return problems
  const drawn = id ? await withImages(body, id) : null
  return (drawn ? drawn.missing : /^\s*::image/m.test(body)) ? [...problems, 'image'] : problems
}

/** The content checks (part 3), run on leaving draft and again when sending starts. */
export async function campaignProblems(row: CampaignRow): Promise<CampaignProblem[]> {
  const problems: CampaignProblem[] = await wordsProblems(row.id, row.subject, row.body)
  if (row.kind === 'notice' && !row.reason) problems.push('reason')
  const on = new Map((await audienceSources()).map(s => [s.key, s]))
  const named = [...audienceOf(row).include, ...audienceOf(row).exclude].map(a => on.get(a.source))
  if (named.some(s => !s)) problems.push('source-unavailable')
  else if (row.kind === 'notice' && named.some(s => !s!.notices)) problems.push('source-not-for-notices')
  return problems
}

/** "Send now" is scheduling for now: there is one path (part 3). */
export async function scheduleCampaign(unit: UnitView, actor: Actor, id: string, at: number | null): Promise<{ at: number }> {
  const row = await campaignById(id)
  const problems = await campaignProblems(row)
  if (problems.length) refuse('communications.campaign.not-ready', 'This notice is not ready to send.', { status: 422, detail: { problems: problems.join(' ') } })
  await requireNoticeSource(actor, row)
  if (!await canSendEmail()) refuse('core.notifications.domain-unverified', 'No email can be sent until the sending domain is set and verified.', { status: 409 })
  const now = nowMs()
  if (at !== null && at < now) refuse('communications.campaign.in-the-past', 'That time has passed.', { status: 422 })
  const when = at ?? now
  unit.add(sql`UPDATE communications_campaigns SET state = 'scheduled', scheduled_for = ${when}, sent_by = ${actor.accountId ?? null}, updated_at = ${now} WHERE id = ${id} AND state = 'draft'`)
    .expect(1, { code: 'communications.campaign.not-draft', reason: 'Only a draft can be scheduled.' })
  unit.audit({ action: 'state', record: ['communications.campaign', id], detail: { to: 'scheduled', at: when, reason: row.reason } })
  unit.announce('communications.campaign.scheduled', { campaignId: id, kind: row.kind, at: when }, { record: ['communications.campaign', id] })
  // Sent now, it starts at once rather than waiting for the five-minute task; the guard is the same.
  if (when <= now) unit.enqueue('communications.start-campaign', { campaignId: id }, { dedupeKey: `start:${id}` })
  return { at: when }
}

/** Back to draft, while sending has not started. */
export async function unscheduleCampaign(unit: UnitView, actor: Actor, id: string): Promise<void> {
  await requireNoticeSource(actor, await campaignById(id))
  unit.add(sql`UPDATE communications_campaigns SET state = 'draft', updated_at = ${nowMs()} WHERE id = ${id} AND state = 'scheduled'`)
    .expect(1, { code: 'communications.campaign.started', reason: 'Sending has started, so it can only be cancelled now.' })
  unit.audit({ action: 'state', record: ['communications.campaign', id], detail: { to: 'draft' } })
}

/** Cancel from preparing, sending or paused: who is still pending is excluded; what core holds still goes. */
export async function cancelCampaign(unit: UnitView, id: string): Promise<void> {
  const row = await campaignById(id)
  const now = nowMs()
  unit.add(sql`UPDATE communications_campaigns SET state = 'cancelled', finished_at = ${now}, updated_at = ${now} WHERE id = ${id} AND state IN ('preparing', 'sending', 'paused')`)
    .expect(1, { code: 'communications.campaign.not-in-progress', reason: 'Only a campaign that is going out can be cancelled.' })
  unit.add(sql`UPDATE communications_campaign_recipients SET state = 'excluded', reason = 'cancelled' WHERE campaign_id = ${id} AND state = 'pending'`)
  unit.add(sql`UPDATE communications_campaigns SET excluded_count = (SELECT count(*) FROM communications_campaign_recipients WHERE campaign_id = ${id} AND state = 'excluded') WHERE id = ${id}`)
  unit.audit({ action: 'state', record: ['communications.campaign', id], detail: { to: 'cancelled', handed: row.handed_count } })
  unit.announce('communications.campaign.cancelled', { campaignId: id, kind: row.kind, handed: row.handed_count }, { record: ['communications.campaign', id] })
}

/** A record's title through its type's resolver, or null when there is none or it has gone. */
async function recordTitle(type: string | null, id: string | null): Promise<string | null> {
  if (!type || !id) return null
  const resolver = (await usePoint<RecordResolver>('core.record-resolver')).find(c => c.id === type)
  return (await resolver?.value.resolve(id))?.title ?? null
}

/** S2: the campaign for its page, with the checks it fails now and whether the viewer may act on it. */
export async function campaignView(id: string, actor: Actor): Promise<CampaignView> {
  const row = await campaignById(id)
  const [include] = audienceOf(row).include
  const source = (await audienceSources()).find(s => s.key === include?.source)
  return {
    id: row.id,
    kind: row.kind,
    side: row.side,
    name: row.name,
    state: row.state,
    reason: row.reason,
    subject: row.subject,
    preheader: row.preheader,
    body: row.body,
    source: { key: include?.source ?? '', label: source?.label ?? null, params: include?.params ?? {} },
    about: row.about_type && row.about_id ? { type: row.about_type, id: row.about_id, title: await recordTitle(row.about_type, row.about_id) } : null,
    scheduledFor: row.scheduled_for,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    recipientsTotal: row.recipients_total,
    handedCount: row.handed_count,
    excludedCount: row.excluded_count,
    problems: row.state === 'draft' ? await campaignProblems(row) : [],
    canSend: (await can(actor, 'communications.notice.send', ['communications.campaign', row.id])).allowed,
  }
}

const NOTICES_SHOWN = 200 // not-policy: a page of notices, newest first

const ABOUT_PRODUCTION = `AND ((about_type = 'core.production' AND about_id = ?1)
  OR (about_type = 'core.performance' AND about_id IN (SELECT id FROM core_performances WHERE production_id = ?1)))`
const ABOUT_PERFORMANCE = 'AND about_type = \'core.performance\' AND about_id = ?1'

/** S4: notices with what each is about and why, newest first; or only those about a production (and its performances) or one performance. */
export async function listNotices(about?: NoticesAbout): Promise<NoticeLine[]> {
  const rows = about
    ? await all<CampaignRow & { updated_at: number }>(`SELECT * FROM communications_campaigns WHERE kind = 'notice' ${'production' in about ? ABOUT_PRODUCTION : ABOUT_PERFORMANCE} ORDER BY updated_at DESC LIMIT ?2`, 'production' in about ? about.production : about.performance, NOTICES_SHOWN)
    : await all<CampaignRow & { updated_at: number }>('SELECT * FROM communications_campaigns WHERE kind = \'notice\' ORDER BY updated_at DESC LIMIT ?', NOTICES_SHOWN)
  return Promise.all(rows.map(async r => ({
    id: r.id,
    name: r.name,
    state: r.state,
    reason: r.reason,
    aboutTitle: await recordTitle(r.about_type, r.about_id),
    when: r.finished_at ?? r.scheduled_for ?? r.updated_at,
    handed: r.handed_count,
  })))
}

/** S2's live preview: the words as typed, through core's own renderer, in the viewer's name. */
export async function previewNotice(actor: Actor, words: { subject: string, preheader: string, body: string, campaignId?: string | null }): Promise<NoticePreview> {
  const name = actor.name ?? null
  const campaignId = words.campaignId ?? null
  const drawn = campaignId ? await withImages(words.body, campaignId) : { text: words.body, images: {} }
  const subject = withFields(words.subject, name, 'subjectName')
  const preheader = withFields(words.preheader, name, 'preheaderName')
  const body = withFields(drawn.text, name)
  const rendered = await previewMessage({ subject: subject.text, preheader: preheader.text || undefined, body: body.text || ' ', images: drawn.images }, { ...subject.values, ...preheader.values, ...body.values })
  return { subject: rendered.subject, html: rendered.html, text: rendered.text, inbox: rendered.inbox, problems: await wordsProblems(campaignId, words.subject, words.body) }
}

/** S5's confirm step: how many the source chooses now. The snapshot may differ by the time it is taken. */
export async function audienceCount(id: string): Promise<number> {
  const [include] = audienceOf(await campaignById(id)).include
  return include ? await (await audienceSource(include.source)).count(include.params) : 0
}

/** COM-13: the campaign as it stands, to the person pressing the button only, marked as a test. */
export async function sendTest(unit: UnitView, actor: Actor, id: string): Promise<void> {
  const row = await campaignById(id)
  if (!actor.accountId) refuse('core.access.signed-out', 'Sign in to send yourself a test.', { status: 401 })
  await requireNoticeSource(actor, row)
  if ((await wordsProblems(row.id, row.subject, row.body)).length) refuse('communications.campaign.not-ready', 'Write a subject and a body that pass the checks first.', { status: 422 })
  // No subject record, so a test never counts in the campaign's results.
  await notify(unit, 'communications.campaign.test', { to: actor.accountId, variables: { campaign: id } })
  unit.audit({ action: 'communications.notice.send', record: ['communications.campaign', id], detail: { test: true } })
}
