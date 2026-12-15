// Slots (forms.slot; form builder specification, part 4, "Slots in detail"): a place another
// module declares where a form can be attached to one of its records, such as a nomination for an
// award. Forms never learns what the record is. An attached form is a placement like the form's
// own link, with its own dates, cap and count, and each response keeps the record it is about.
import { getQuery, type H3Event } from 'h3'
import { all, first, newId, refuse, requireAbility, siteUrl, usePoint, type Actor, type UnitView } from '#kit'
import type { RecordResolver } from '#modules/core'
import type { FormRow } from './forms'
import { LINK_SLOT } from './db/schema'
import { PLACE, getLink, shut, type LinkRow, type StoredPlace } from './response-rows'
import { sourceOf } from './sources'
import { slotPath } from '../shared/slot-paths'

export interface FormsSlot {
  /** `<module>.<name>`, such as `awards.nomination`. Never changes. */
  id: string
  /** The record type a response here is about. */
  subject: string
  /** The translation key of its name, as the builder and the response page show it. */
  label: string
  /** The ability needed, on the record, to attach a form here or take one away. */
  attach: string
  /** The most forms one record carries here at once. One unless said. */
  limit?: number
  /** A forms.source that names the subject's records, so a response can say what it is about. */
  source?: string
  /**
   * With no source, the record is named by its title as the subject type's core.record-resolver gives
   * it. Only for a title that anybody the form is offered to may read: the answering page shows it.
   */
  named?: boolean
  /**
   * The host lists its own responses once an outcome action has made a record from one (a proposal's
   * entry, say), so My forms leaves those out and the person finds them in one place.
   */
  listedByHost?: boolean
  /**
   * `submission` (when left out): a form answered once, attached to one record. `record`: custom
   * fields, a form attached once for every record of the type and filled in on each record's page.
   */
  mode?: 'submission' | 'record'
  /** Record mode: the ability needed, on the record, to fill in or change its fields. */
  edit?: string
  /** The host's page for a record, a console or Admin address with `{subject}` for the record (`SLOT_PATH`). */
  to?: string
}

/** Where a record-mode form is attached: to every record of the slot's type, not to one of them. */
export const EVERY = '*'
export const modeOf = (slot: FormsSlot): 'submission' | 'record' => slot.mode ?? 'submission'

/**
 * The condition, as text, that the response aliased `alias` is sent in a slot whose host now lists it
 * (`listedByHost`), because an action made a record from it. Binds nothing.
 */
export async function listedByHostSql(alias: string): Promise<string> {
  const keys = (await slots()).filter(s => s.listedByHost).map(s => `'${s.id.replace(/'/g, '')}'`)
  if (!keys.length) return '0'
  return `(${alias}.state = 'submitted' AND (SELECT slot_key FROM forms_placements WHERE id = ${alias}.placement_id) IN (${keys.join(', ')})
    AND EXISTS (SELECT 1 FROM forms_action_runs a WHERE a.response_id = ${alias}.id AND a.state = 'done' AND a.record_type IS NOT NULL))`
}

export async function slots(): Promise<FormsSlot[]> {
  return (await usePoint<FormsSlot>('forms.slot')).map(c => c.value)
}
export const slotOf = async (id: string | undefined): Promise<FormsSlot | undefined> => (await slots()).find(s => s.id === id)

/** A slot by id, or a refusal that reads the same whether it was never declared or its module is off. */
export async function requireSlot(id: string | undefined): Promise<FormsSlot> {
  return await slotOf(id) ?? refuse('forms.slot.not-found', 'A form cannot be attached here.', { status: 404 }) // not-policy: HTTP status
}

/** The place an address names, as `?place=`. */
export function placeIn(event: H3Event): string | undefined {
  const place = getQuery(event).place
  return typeof place === 'string' && place ? place : undefined
}

const read = (row: StoredPlace | null): LinkRow | null => row ? { ...row, onePerPerson: !!row.onePerPerson } : null

/**
 * Where a form is being answered: its own link, or, when the address names one, a place it is
 * attached. An attachment that has been taken away, or whose module is switched off, is not there.
 */
export async function placeOf(form: FormRow, placeId: string | undefined): Promise<LinkRow | null> {
  if (!placeId) return getLink(form.id)
  const place = read(await first<StoredPlace>(`SELECT ${PLACE} FROM forms_placements WHERE id = ? AND form_id = ? AND slot_key <> '${LINK_SLOT}' AND status <> 'ended'`, placeId, form.id))
  return place && await slotOf(place.slotKey) ? place : null
}

export interface Attached extends LinkRow { title: string, slug: string, formStatus: string, anonymous: boolean, address: string, published: boolean }

/** The forms attached to a record in a slot, oldest first. Those taken away are left out. */
export async function attachedTo(slot: string, subjectId: string): Promise<Attached[]> {
  const rows = await all<StoredPlace & { title: string, slug: string, formStatus: string, anonymous: number, published: number }>(
    `SELECT ${PLACE.split(', ').map(c => `p.${c}`).join(', ')}, f.title, f.slug, f.status AS formStatus, f.anonymous, f.live_version_id IS NOT NULL AS published
     FROM forms_placements p JOIN forms_forms f ON f.id = p.form_id WHERE p.slot_key = ? AND p.subject_id = ? AND p.status <> 'ended' ORDER BY p.created_at, p.id`, slot, subjectId)
  return Promise.all(rows.map(async r => ({ ...r, onePerPerson: !!r.onePerPerson, anonymous: !!r.anonymous, published: !!r.published, address: await siteUrl(`/forms/${r.slug}?place=${r.id}`) })))
}

/**
 * Whether this person may attach a form here or take one away. Custom fields are attached for
 * every record of the type at once, so the ability is asked for outright, not on one record.
 */
export async function mayAttach(actor: Actor, slot: FormsSlot, subjectId: string): Promise<void> {
  if ((modeOf(slot) === 'record') !== (subjectId === EVERY)) refuse('forms.slot.not-found', 'A form cannot be attached here.', { status: 404 }) // not-policy: HTTP status
  if (subjectId === EVERY) await requireAbility(actor, slot.attach as never)
  else await requireAbility(actor, slot.attach as never, [slot.subject, subjectId])
}

/** For the audit entry: the record a form is attached to, or that it is attached for every record. */
const about = (subjectId: string) => subjectId === EVERY ? { every: true } : { subject: subjectId }

export interface Terms { audience: 'anyone' | 'signed_in', opensAt: number | null, closesAt: number | null, responseCap: number | null, onePerPerson: boolean, status: 'active' | 'paused' }

/**
 * Attaches a published form to a record, or changes the terms of one already there. A form taken
 * away and attached again carries on with the place it had, so its responses stay together.
 */
export async function attach(unit: UnitView, input: { slot: FormsSlot, subjectId: string, form: FormRow, terms: Terms, actor: Actor, at: number }): Promise<string> {
  const { slot, form, terms } = input
  if (form.mode !== modeOf(slot)) return refuse('forms.slot.wrong-mode', 'This form cannot be attached here.', { status: 409, remedy: modeOf(slot) === 'record' ? 'Attach a set of custom fields, not a form people send.' : undefined }) // not-policy: HTTP status
  if (terms.opensAt !== null && terms.closesAt !== null && terms.closesAt <= terms.opensAt)
    return refuse('forms.link.dates', 'The form must close after it opens.', { status: 422, fields: { closesAt: 'forms.link.dates' } }) // not-policy: HTTP status
  if (form.anonymous && terms.onePerPerson)
    return refuse('forms.link.anonymous-once', 'An anonymous form cannot hold people to one response each.', { status: 422, fields: { onePerPerson: 'forms.link.anonymous-once' } }) // not-policy: HTTP status
  const existing = await first<{ id: string, status: string, responseCount: number }>('SELECT id, status, response_count AS responseCount FROM forms_placements WHERE slot_key = ? AND subject_type = ? AND subject_id = ? AND form_id = ?', slot.id, slot.subject, input.subjectId, form.id)
  const held = !!existing && existing.status !== 'ended'
  // A form started for this place holds it as a draft (part 17); any other must be published first.
  if (!held && (!form.liveVersionId || form.status === 'archived')) return refuse('forms.slot.unpublished', 'Publish this form before attaching it.', { status: 409 }) // not-policy: HTTP status
  if (existing && terms.responseCap !== null && terms.responseCap < existing.responseCount)
    return refuse('forms.link.cap-below', `This form already has ${existing.responseCount} responses, so the cap cannot be lower.`, { status: 422, fields: { responseCap: 'forms.link.cap-below' } }) // not-policy: HTTP status
  const values = [terms.audience, terms.opensAt, terms.closesAt, terms.responseCap, terms.onePerPerson ? 1 : 0, terms.status]
  const id = existing?.id ?? newId('fpl')
  if (existing) {
    unit.add({ sql: 'UPDATE forms_placements SET audience = ?, opens_at = ?, closes_at = ?, response_cap = ?, one_per_person = ?, status = ? WHERE id = ?', params: [...values, id] }).expect(1)
  }
  else {
    insertPlace(unit, { id, slot, subjectId: input.subjectId, formId: form.id, terms, accountId: input.actor.accountId ?? null, at: input.at })
  }
  if (!held) holdLimit(unit, id, slot, input.subjectId)
  unit.audit({ action: 'update', record: ['forms.form', form.id], detail: { slot: slot.id, ...about(input.subjectId), attached: held ? 'changed' : 'made', status: terms.status } })
  return id
}

function insertPlace(unit: UnitView, input: { id: string, slot: FormsSlot, subjectId: string, formId: string, terms: Terms, accountId: string | null, at: number }): void {
  const { terms } = input
  unit.add({
    sql: 'INSERT INTO forms_placements (id, form_id, slot_key, subject_type, subject_id, audience, opens_at, closes_at, response_cap, one_per_person, status, response_count, edit_after_submit, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, \'never\', ?, ?)',
    params: [input.id, input.formId, input.slot.id, input.slot.subject, input.subjectId, terms.audience, terms.opensAt, terms.closesAt, terms.responseCap, terms.onePerPerson ? 1 : 0, terms.status, input.accountId, input.at],
  }).expect(1)
}

/** The limit is held by the statement, so two people attaching at once cannot both take the last place. */
function holdLimit(unit: UnitView, id: string, slot: FormsSlot, subjectId: string): void {
  unit.add({
    sql: 'UPDATE forms_placements SET status = status WHERE id = ? AND (SELECT count(*) FROM forms_placements WHERE slot_key = ? AND subject_type = ? AND subject_id = ? AND status <> \'ended\') <= ?',
    params: [id, slot.id, slot.subject, subjectId, slot.limit ?? 1],
  }).expect(1, { code: 'forms.slot.full', reason: 'No more forms can be attached here.', remedy: 'Take one away first.' })
}

/** What a place is offered on until somebody says otherwise: to people signed in, with no dates and no cap. */
const TO_BEGIN: Terms = { audience: 'signed_in', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' }

/**
 * Gives a form being made the place it is for (part 17), in the unit that makes it: the draft holds
 * the place and answers to nobody until it is published. The caller has asked `mayAttach`.
 */
export function holdPlace(unit: UnitView, input: { slot: FormsSlot, subjectId: string, formId: string, actor: Actor, at: number }): string {
  const id = newId('fpl')
  insertPlace(unit, { id, slot: input.slot, subjectId: input.subjectId, formId: input.formId, terms: TO_BEGIN, accountId: input.actor.accountId ?? null, at: input.at })
  holdLimit(unit, id, input.slot, input.subjectId)
  return id
}

/**
 * The names of a slot's records by id: from its source, or with `named` from the titles its record
 * type resolves to. An id neither knows is left out.
 */
export async function namesIn(slot: Pick<FormsSlot, 'source' | 'named' | 'subject'>, ids: string[]): Promise<Record<string, string>> {
  const wanted = ids.filter(id => id !== EVERY)
  if (!wanted.length) return {}
  const source = await sourceOf(slot.source)
  if (source) return source.labels(wanted)
  if (!slot.named) return {}
  const resolver = (await usePoint<RecordResolver>('core.record-resolver')).find(r => r.id === slot.subject)?.value
  if (!resolver) return {}
  const found = await Promise.all([...new Set(wanted)].map(async id => [id, (await resolver.resolve(id))?.title] as const))
  return Object.fromEntries(found.filter((f): f is readonly [string, string] => !!f[1]))
}

/** A place a form holds: `module` declares the slot (its area in the Forms list), `to` is the host's page for the record. */
export interface FormUse { slot: string, label: string, subject: string, name: string | null, module: string, to: string | null }

/**
 * The places forms hold now, by form: each slot's name and, where the slot can name it, the record's,
 * with the module that declares the slot and the page for the record. A place whose module is
 * switched off is left out. For one form, or for every form.
 */
export async function usesOf(formId?: string): Promise<Map<string, FormUse[]>> {
  const rows = await all<{ formId: string, slotKey: string, subjectId: string }>(
    `SELECT form_id AS formId, slot_key AS slotKey, subject_id AS subjectId FROM forms_placements
     WHERE slot_key <> '${LINK_SLOT}' AND subject_id IS NOT NULL AND status <> 'ended' AND (?1 IS NULL OR form_id = ?1) ORDER BY created_at, id`, formId ?? null)
  const declared = new Map((await usePoint<FormsSlot>('forms.slot')).map(c => [c.value.id, { ...c.value, module: c.module }]))
  const names = new Map<string, Record<string, string>>()
  for (const key of new Set(rows.map(r => r.slotKey))) {
    const slot = declared.get(key)
    names.set(key, slot ? await namesIn(slot, [...new Set(rows.filter(r => r.slotKey === key).map(r => r.subjectId))]) : {})
  }
  const out = new Map<string, FormUse[]>()
  for (const r of rows) {
    const slot = declared.get(r.slotKey)
    if (!slot) continue
    const use = { slot: slot.id, label: slot.label, subject: r.subjectId, name: names.get(r.slotKey)?.[r.subjectId] ?? null, module: slot.module, to: slotPath(slot.to, r.subjectId) }
    out.set(r.formId, [...(out.get(r.formId) ?? []), use])
  }
  return out
}

/** Takes a form away from a record. Its responses stay, and stay about that record. */
export function detach(unit: UnitView, input: { slot: FormsSlot, subjectId: string, formId: string }): void {
  unit.add({ sql: 'UPDATE forms_placements SET status = \'ended\' WHERE slot_key = ? AND subject_type = ? AND subject_id = ? AND form_id = ? AND status <> \'ended\'', params: [input.slot.id, input.slot.subject, input.subjectId, input.formId] })
    .expect(1, { code: 'forms.slot.not-attached', reason: 'This form is not attached here.' })
  unit.audit({ action: 'update', record: ['forms.form', input.formId], detail: { slot: input.slot.id, ...about(input.subjectId), attached: 'ended' } })
}

/** What a response is about, in words: the slot's name and, where the slot can name it, the record's. */
export async function aboutOf(response: { placementId: string, subjectType: string | null, subjectId: string | null }): Promise<{ slot: string, label: string, name: string | null } | null> {
  if (!response.subjectId) return null
  const place = await first<{ slotKey: string }>('SELECT slot_key AS slotKey FROM forms_placements WHERE id = ?', response.placementId)
  const slot = await slotOf(place?.slotKey)
  if (!slot) return null
  return { slot: slot.id, label: slot.label, name: (await namesIn(slot, [response.subjectId]))[response.subjectId] ?? null }
}

export interface PlaceRead { id: string, slot: string, label: string, subject: string, name: string | null }

/**
 * One of a form's places on a record, for reading the responses sent there: taken away or not, so
 * long as its module is on. Anything else, the form's own link included, is refused.
 */
export async function requirePlace(formId: string, placeId: string): Promise<PlaceRead> {
  const place = await first<{ slotKey: string, subjectType: string, subjectId: string }>(
    `SELECT slot_key AS slotKey, subject_type AS subjectType, subject_id AS subjectId FROM forms_placements WHERE id = ? AND form_id = ? AND slot_key <> '${LINK_SLOT}' AND subject_id IS NOT NULL`, placeId, formId)
  const about = place && await aboutOf({ placementId: placeId, ...place })
  if (!place || !about) return refuse('forms.place.not-found', 'This form is not used there.', { status: 404 }) // not-policy: HTTP status
  return { id: placeId, slot: about.slot, label: about.label, subject: place.subjectId, name: about.name }
}

export interface OpenHere { subjectId: string, name: string | null, formId: string, title: string, address: string, closesAt: number | null }
const MOST_OPEN = 50 // not-policy: more than one screen offers

/**
 * The forms in a slot this person could answer now, across its records or on one of them: for a
 * module's own screens to offer ("Nominate somebody"). One that is paused, not yet open, closed,
 * full, for people signed in when they are not, or already answered by them is left out.
 */
export async function openIn(slot: FormsSlot, actor: Actor, at: number, subjectId?: string): Promise<OpenHere[]> {
  if (modeOf(slot) === 'record') return []
  const rows = await all<StoredPlace & { title: string, slug: string, formStatus: string, anonymous: number, liveVersionId: string | null }>(
    `SELECT ${PLACE.split(', ').map(c => `p.${c}`).join(', ')}, f.title, f.slug, f.status AS formStatus, f.anonymous, f.live_version_id AS liveVersionId
     FROM forms_placements p JOIN forms_forms f ON f.id = p.form_id
     WHERE p.slot_key = ?1 AND p.status = 'active' AND f.status = 'live' AND f.live_version_id IS NOT NULL AND (?2 IS NULL OR p.subject_id = ?2)
     ORDER BY p.created_at, p.id LIMIT ${MOST_OPEN}`, slot.id, subjectId ?? null)
  const names = await namesIn(slot, [...new Set(rows.map(r => r.subjectId).filter((id): id is string => !!id))])
  const out: OpenHere[] = []
  for (const r of rows) {
    const link = { ...r, onePerPerson: !!r.onePerPerson }
    if (!r.subjectId || await shut({ status: r.formStatus } as FormRow, link, actor, at)) continue
    out.push({ subjectId: r.subjectId, name: names[r.subjectId] ?? null, formId: r.formId, title: r.title, address: `/forms/${r.slug}?place=${r.id}`, closesAt: r.closesAt })
  }
  return out
}
