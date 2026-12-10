// A form started for a place (part 17): it holds the place from the start, answers to nobody until
// it is published, and is live there once it is. A form knows where it is used, naming the record
// where the slot can, and its responses can be read for one place.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, type Actor } from '#kit'
import { inContext, person, rows } from '../../../../tests/integration/helpers'
import { OPEN, account, definition, publish, question, raw, ready, req } from './stage'
import { slotAsks, slotForms } from '../../server/services'

const keeper = person(['forms.form.create', 'forms.form.edit', 'forms.form.publish', 'forms.response.read', 'forms.response.export', 'gallery.sample.manage', 'gallery.sample.view'], { name: 'Kit Keeper', reassertedAt: Date.UTC(2026, 11, 10, 12) })
const builder = person(['forms.form.create', 'forms.form.edit', 'forms.form.publish'], { name: 'Bo Builder' })
const member = person([], { name: 'Mo Member' })
const actorOf = (who: ReturnType<typeof person>): Actor => ({ kind: 'person', accountId: who.accountId, grants: [] } as unknown as Actor)
const show = () => `prod-${newId('tst').slice(-8).toLowerCase()}`
const FEEDBACK = 'gallery.show-feedback'
const FIELDS = 'gallery.show-fields'

beforeAll(async () => {
  await ready()
  for (const who of [keeper, builder, member]) await account(who)
  await rows('INSERT INTO core_settings (key, value, updated_at) VALUES (\'core.site.origin\', ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value', JSON.stringify('https://theatre.example'))
})

describe('a form started for a place', () => {
  it('holds the place as a draft, and is live there once published', async () => {
    const subject = show()
    const made = await req('POST', '/api/forms/forms', { title: 'After the show', place: { slot: FEEDBACK, subject } }, keeper)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const formId = made.body.formId as string
    expect(await rows('SELECT slot_key, subject_type, subject_id, status, audience FROM forms_placements WHERE form_id = ?', formId))
      .toEqual([{ slot_key: FEEDBACK, subject_type: 'gallery.production', subject_id: subject, status: 'active', audience: 'signed_in' }])

    // The control lists it as a draft; nobody is asked anything yet.
    const there = await req('GET', `/api/forms/slots/${FEEDBACK}/${subject}`, undefined, keeper)
    expect(there.body.attached).toMatchObject([{ formId, title: 'After the show', published: false }])
    expect((await inContext(() => slotForms(FEEDBACK, subject, actorOf(member)), actorOf(member))).forms).toEqual([])
    expect(await inContext(() => slotAsks(FEEDBACK, subject))).toBe(false)

    // Its terms can be set while it is a draft.
    expect((await req('PUT', `/api/forms/slots/${FEEDBACK}/${subject}/${formId}`, { ...OPEN, audience: 'signed_in', onePerPerson: true }, keeper)).status).toBe(200)

    expect((await req('PATCH', `/api/forms/forms/${formId}`, { retentionDays: 365 }, keeper)).status).toBe(200)
    const done = await publish(formId, definition(question('liked', { type: 'yesno', required: true })))
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    const live = await inContext(() => slotForms(FEEDBACK, subject, actorOf(member)), actorOf(member))
    expect(live.forms).toMatchObject([{ formId, state: 'open' }])
    expect((await req('GET', `/api/forms/slots/${FEEDBACK}/${subject}`, undefined, keeper)).body.attached).toMatchObject([{ formId, published: true }])
  })

  it('asks for the slot\'s ability, and makes no form when refused', async () => {
    const title = `Not allowed ${newId('tst')}`
    const refused = await req('POST', '/api/forms/forms', { title, place: { slot: FEEDBACK, subject: show() } }, builder)
    expect(refused.status).toBe(403)
    expect(await rows('SELECT id FROM forms_forms WHERE title = ?', title)).toEqual([])
    expect((await req('POST', '/api/forms/forms', { title, place: { slot: 'gallery.nowhere', subject: show() } }, keeper)).body.code).toBe('forms.slot.not-found')
  })

  it('keeps the slot\'s limit, and makes no form in a place that is full', async () => {
    const subject = show()
    expect((await req('POST', '/api/forms/forms', { title: 'First', place: { slot: FEEDBACK, subject } }, keeper)).status).toBe(200)
    const title = `Second ${newId('tst')}`
    const full = await req('POST', '/api/forms/forms', { title, place: { slot: FEEDBACK, subject } }, keeper)
    expect(full.body.code).toBe('forms.slot.full')
    expect(await rows('SELECT id FROM forms_forms WHERE title = ?', title)).toEqual([])
  })

  it('takes the slot\'s mode: custom fields for every record', async () => {
    const made = await req('POST', '/api/forms/forms', { title: 'Tech notes', place: { slot: FIELDS, subject: '*' } }, keeper)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await rows('SELECT f.mode, p.subject_id FROM forms_forms f JOIN forms_placements p ON p.form_id = f.id WHERE f.id = ?', made.body.formId)).toEqual([{ mode: 'record', subject_id: '*' }])
    // One record alone is not a place for custom fields.
    expect((await req('POST', '/api/forms/forms', { title: 'Tech notes', place: { slot: FIELDS, subject: show() } }, keeper)).body.code).toBe('forms.slot.not-found')
    // An unpublished set of fields is not on a record's page.
    const page = await req('GET', `/api/forms/records/${FIELDS}/${show()}`, undefined, keeper)
    expect(page.body.sets.find((s: { formId: string }) => s.formId === made.body.formId)).toBeUndefined()
  })

  it('still refuses to attach an unpublished form to a place it does not hold', async () => {
    const made = await req('POST', '/api/forms/forms', { title: 'Loose draft' }, keeper)
    expect((await req('PUT', `/api/forms/slots/${FEEDBACK}/${show()}/${made.body.formId}`, OPEN, keeper)).body.code).toBe('forms.slot.unpublished')
  })
})

describe('where a form is used', () => {
  it('is told in the list and to the builder, and a form in a place counts as shared', async () => {
    const subject = show()
    const made = await req('POST', '/api/forms/forms', { title: 'Used somewhere', place: { slot: FEEDBACK, subject } }, keeper)
    const formId = made.body.formId as string
    const loose = (await req('POST', '/api/forms/forms', { title: 'Used nowhere' }, keeper)).body.formId as string

    // Each use names the module that declares its slot, its area in the list, and the host's page for the record.
    const use = { slot: FEEDBACK, label: 'gallery.forms.feedback.label', subject, name: null, module: 'gallery', to: `/console/gallery/productions/${subject}?tab=forms` }
    const list = (await req('GET', '/api/forms/forms', undefined, keeper)).body.forms as { id: string, uses: unknown[] }[]
    expect(list.find(f => f.id === formId)!.uses).toEqual([use])
    expect(list.find(f => f.id === loose)!.uses).toEqual([])

    const one = await req('GET', `/api/forms/forms/${formId}`, undefined, keeper)
    expect(one.body.places).toEqual([use])
    expect(one.body.shared).toBe(true)
    expect((await req('GET', `/api/forms/forms/${loose}`, undefined, keeper)).body).toMatchObject({ places: [], shared: false })

    // Taken away, it is used nowhere again.
    expect((await req('DELETE', `/api/forms/slots/${FEEDBACK}/${subject}/${formId}`, {}, keeper)).status).toBe(200)
    expect((await req('GET', `/api/forms/forms/${formId}`, undefined, keeper)).body.places).toEqual([])
  })

  it('gives no page for custom fields on every record, and one row for a form in two places', async () => {
    const fields = (await req('POST', '/api/forms/forms', { title: 'Fields everywhere', place: { slot: FIELDS, subject: '*' } }, keeper)).body.formId as string
    const place = (await req('GET', `/api/forms/forms/${fields}`, undefined, keeper)).body.places
    expect(place).toEqual([{ slot: FIELDS, label: 'gallery.forms.fields.label', subject: '*', name: null, module: 'gallery', to: null }])

    // A record's id is put into its page's address as a part of a path, never as more of the path.
    const [first, second] = [`${show()}/x`, show()]
    const twice = (await req('POST', '/api/forms/forms', { title: 'Two shows', place: { slot: FEEDBACK, subject: first } }, keeper)).body.formId as string
    expect((await req('PATCH', `/api/forms/forms/${twice}`, { retentionDays: 365 }, keeper)).status).toBe(200)
    expect((await publish(twice, definition(question('liked', { type: 'yesno', required: true })))).status).toBe(200)
    expect((await req('PUT', `/api/forms/slots/${FEEDBACK}/${second}/${twice}`, OPEN, keeper)).status).toBe(200)
    const list = (await req('GET', '/api/forms/forms', undefined, keeper)).body.forms as { id: string, uses: { subject: string, to: string | null }[] }[]
    expect(list.filter(f => f.id === twice)).toHaveLength(1)
    expect(list.find(f => f.id === twice)!.uses.map(u => [u.subject, u.to])).toEqual([
      [first, `/console/gallery/productions/${encodeURIComponent(first)}?tab=forms`],
      [second, `/console/gallery/productions/${second}?tab=forms`],
    ])
  })
})

/** A published form in a place on each of these sample productions, taking answers from anybody. */
async function inPlaces(title: string, ...subjects: string[]): Promise<{ formId: string, slug: string, places: string[] }> {
  const formId = (await req('POST', '/api/forms/forms', { title, place: { slot: FEEDBACK, subject: subjects[0] } }, keeper)).body.formId as string
  expect((await req('PATCH', `/api/forms/forms/${formId}`, { retentionDays: 365 }, keeper)).status).toBe(200)
  expect((await publish(formId, definition(question('liked', { required: true })))).status).toBe(200)
  const places: string[] = []
  for (const subject of subjects) {
    const put = await req('PUT', `/api/forms/slots/${FEEDBACK}/${subject}/${formId}`, OPEN, keeper)
    expect(put.status, JSON.stringify(put.body)).toBe(200)
    places.push(put.body.placementId as string)
  }
  return { formId, slug: (await req('GET', `/api/forms/forms/${formId}`, undefined, keeper)).body.form.slug as string, places }
}
const sendAt = (slug: string, place: string) => req('POST', `/api/forms/open/${slug}/responses?place=${place}`, { responseId: newId('fres'), answers: { liked: 'Loved it', respondent: 'fan@example.org' } }, null)

describe('a place named after its record', () => {
  it('takes the record\'s title from its type where the slot asks for it', async () => {
    // The sample productions are named by their record resolver: prod-3 is Twelfth Night.
    const { formId, slug, places } = await inPlaces('Named place', 'prod-3')
    const use = (await req('GET', `/api/forms/forms/${formId}`, undefined, keeper)).body.places
    expect(use).toMatchObject([{ slot: FEEDBACK, subject: 'prod-3', name: 'Twelfth Night' }])
    const list = (await req('GET', '/api/forms/forms', undefined, keeper)).body.forms as { id: string, uses: { name: string | null }[] }[]
    expect(list.find(f => f.id === formId)!.uses).toMatchObject([{ name: 'Twelfth Night' }])

    // The answering page and the response say what they are about in the same words.
    expect((await req('GET', `/api/forms/open/${slug}?place=${places[0]}`, undefined, null)).body.about).toMatchObject({ slot: FEEDBACK, name: 'Twelfth Night' })
    const sent = await sendAt(slug, places[0]!)
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    const [row] = (await req('GET', `/api/forms/forms/${formId}/responses`, undefined, keeper)).body.rows as { id: string }[]
    expect((await req('GET', `/api/forms/forms/${formId}/responses/${row!.id}`, undefined, keeper)).body.about).toMatchObject({ name: 'Twelfth Night' })
  })
})

describe('responses read for one place', () => {
  it('lists only the responses sent there, and says how many came from elsewhere', async () => {
    const { formId, slug, places } = await inPlaces('Two shows', 'prod-4', 'prod-5')
    const [here, there] = places as [string, string]
    for (const place of [here, here, there]) expect((await sendAt(slug, place)).status).toBe(200)

    const read = await req('GET', `/api/forms/forms/${formId}/responses?place=${here}`, undefined, keeper)
    expect(read.status, JSON.stringify(read.body)).toBe(200)
    expect(read.body.total).toBe(2)
    expect(read.body.rows).toHaveLength(2)
    expect(read.body.place).toEqual({ id: here, slot: FEEDBACK, label: 'gallery.forms.feedback.label', subject: 'prod-4', name: 'The Tempest', elsewhere: 1 })

    // Without a place it is every response, as before.
    const every = await req('GET', `/api/forms/forms/${formId}/responses`, undefined, keeper)
    expect(every.body.total).toBe(3)
    expect(every.body.place).toBeNull()

    // The export follows the place too.
    const csv = await raw('GET', `/api/forms/forms/${formId}/responses/export?place=${there}`, keeper)
    expect(csv.status, csv.text).toBe(200)
    expect(csv.text.trim().split('\n')).toHaveLength(2)

    // A place of another form is not one of this form's.
    const other = await inPlaces('Another show', 'prod-6')
    expect((await req('GET', `/api/forms/forms/${formId}/responses?place=${other.places[0]}`, undefined, keeper)).body.code).toBe('forms.place.not-found')
  })

  it('tells the slot\'s control how many responses each form has there and whether they can be read', async () => {
    const subject = show()
    const { slug, places } = await inPlaces('Counted', subject)
    expect((await sendAt(slug, places[0]!)).status).toBe(200)
    const there = await req('GET', `/api/forms/slots/${FEEDBACK}/${subject}`, undefined, keeper)
    expect(there.body.attached).toMatchObject([{ responseCount: 1, canRead: true }])
    const attacher = person(['gallery.sample.manage'], { name: 'At Tacher' })
    await account(attacher)
    expect((await req('GET', `/api/forms/slots/${FEEDBACK}/${subject}`, undefined, attacher)).body.attached).toMatchObject([{ responseCount: 1, canRead: false }])
  })
})
