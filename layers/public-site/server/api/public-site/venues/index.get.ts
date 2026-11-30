// The venues index (/venues): every active venue audiences go to, by name, with its address, its
// own access features and other modules' marks (such as the current festival's), each linking to its page.
import { defineRoute } from '#kit'
import { publicVenues } from '#modules/core'
import { venueMarks } from '../../../shape'

export default defineRoute({ public: true, rateLimit: 'default' }, async () => {
  const venues = await publicVenues()
  const marks = await venueMarks(venues.map(v => v.id))
  return { venues: venues.map(v => ({ ...v, marks: marks.get(v.id) ?? [] })) }
})
