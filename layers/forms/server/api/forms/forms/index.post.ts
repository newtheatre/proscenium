// Starts a form (FB-201, FB-208): blank, from a template, or from a file exported from this or
// another site. A form from a template is a copy that remembers only which one it was. An imported
// definition is checked against the format like any other, and keeps its own question ids, which
// only need to be unique within the form. A form started for a place holds it from the start (part 17).
import { z } from 'zod'
import { defineRoute, newId, nowMs, refuse, type Actor } from '#kit'
import { TITLE_LENGTH, blankDefinition, freeSlug, parseOrRefuse } from '../../../forms'
import { FORM_MODES } from '../../../db/schema'
import { holdPlace, mayAttach, modeOf, requireSlot } from '../../../slots'
import { startFrom } from '../../../templates'

const input = z.object({
  title: z.string().trim().min(1).max(TITLE_LENGTH),
  mode: z.enum(FORM_MODES).default('submission'),
  definition: z.unknown().optional(),
  template: z.string().max(64).optional(), // not-policy: shape bound
  // The place the form is for (part 17): it holds it from the start, and is live there once published.
  place: z.object({ slot: z.string().max(120), subject: z.string().min(1).max(120) }).optional(), // not-policy: shape bound
})

type Input = z.infer<typeof input>

/** What the form starts from: a template's copy, an imported definition checked against the format, or one empty page. */
async function startingPoint(input: Input) {
  const from = input.definition === undefined && input.template ? await startFrom(input.template) : null
  if (from) return { from, definition: from.definition }
  return { from, definition: input.definition === undefined ? blankDefinition() : await parseOrRefuse(input.definition) }
}

/** The slot the form is for, once this person may attach there and the template suits it. */
async function slotFor(input: Input, actor: Actor, templateMode: 'submission' | 'record' | null | undefined) {
  if (!input.place) return null
  const slot = await requireSlot(input.place.slot)
  await mayAttach(actor, slot, input.place.subject)
  if (templateMode && templateMode !== modeOf(slot)) refuse('forms.slot.wrong-mode', 'This template cannot be used here.', { status: 409 }) // not-policy: HTTP status
  return slot
}

export default defineRoute({ ability: 'forms.form.create', rateLimit: 'write', idempotent: true, input }, async (_event, { input, actor, unit }) => {
  const { from, definition } = await startingPoint(input)
  const slot = await slotFor(input, actor, from?.mode)
  // A form for a place takes its slot's mode; a template made for custom fields makes a set of fields.
  const mode = slot ? modeOf(slot) : from?.mode ?? input.mode
  const id = newId('frm')
  const slug = await freeSlug(input.title)
  const at = nowMs()
  const template = from ? input.template! : null
  unit.add({
    sql: 'INSERT OR IGNORE INTO forms_forms (id, slug, title, mode, status, anonymous, retention_days, template_key, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    params: [id, slug, input.title, mode, 'draft', from?.anonymous ? 1 : 0, mode === 'record' ? null : from?.retentionDays ?? null, template, actor.accountId, at],
  }).expect(1, { code: 'forms.form.slug-taken', reason: 'Another form was given this address at the same moment.', remedy: 'Try again.' })
  unit.add({
    sql: 'INSERT INTO forms_drafts (form_id, definition, format, edit_revision, edited_by, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
    params: [id, JSON.stringify(definition), definition.format, actor.accountId, at],
  })
  if (slot) holdPlace(unit, { slot, subjectId: input.place!.subject, formId: id, actor, at })
  unit.audit({ action: 'create', record: ['forms.form', id], detail: { imported: input.definition !== undefined, ...(template ? { template } : {}), ...(slot ? { slot: slot.id } : {}) } })
  return { formId: id, slug }
})
