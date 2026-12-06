// One production with its content warnings and staging effects, what publishing still needs, the theatre's
// defaults its empty fields stand for, other modules' notes on its fields, and the lists its pickers offer.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { getProduction, listSeasons, publishingNeeds } from '../../../../programme/service'
import { listTermGroups, listTerms } from '../../../../vocabularies/service'
import { theatreDefaults } from '../../../../programme/performances'
import { sellsHere } from '../../../../programme/booking'
import { usualSpaceOptions } from '../../../../programme/usual-space'
import { fieldNotesFor } from '../../../../programme/field-notes'

export default defineRoute({
  ability: 'core.production.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({}),
}, async (_event, { record }) => {
  const option = (t: { id: string, label: string, retired: boolean }) => ({ id: t.id, label: t.label, retired: t.retired })
  const [production, needs, categories, advisories, groups, effects, reasons, seasons, theatre, sells, spaces, fieldNotes] = await Promise.all([
    getProduction(record!.id),
    publishingNeeds(record!.id),
    listTerms('core.production-category', { includeRetired: true }),
    listTerms('core.advisory', { includeRetired: true }),
    listTermGroups('core.advisory'),
    listTerms('core.staging-effect', { includeRetired: true }),
    listTerms('core.cancel-reason'),
    listSeasons(),
    theatreDefaults(),
    sellsHere(),
    usualSpaceOptions(),
    fieldNotesFor('core.production', record!.id),
  ])
  return {
    production,
    needs,
    // What the production's empty fields stand for, and whether anything here sells tickets (else it needs a booking link).
    theatre,
    sellsHere: sells,
    fieldNotes,
    options: { categories: categories.map(option), advisories: advisories.map(t => ({ ...option(t), description: t.description, groupId: t.groupId })), advisoryGroups: groups.map(g => ({ id: g.id, label: g.label })), effects: effects.map(t => ({ ...option(t), description: t.description, icon: t.icon })), reasons: reasons.map(option), seasons: seasons.filter(s => s.state !== 'archived' || s.id === production.seasonId).map(s => ({ id: s.id, name: s.name })), spaces: (production.usualSpaceId && !spaces.some(s => s.id === production.usualSpaceId) ? await usualSpaceOptions(production.usualSpaceId) : spaces).map(({ id, label }) => ({ id, label })) },
  }
})
