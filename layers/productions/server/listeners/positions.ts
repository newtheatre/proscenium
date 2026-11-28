// Productions was switched on: seed the theatre's positions (part 2, PD-01). Seeding twice adds nothing.
import { defineListener } from '#kit'
import { seedPositions } from '../positions'

export default defineListener(async (event, unit) => {
  if (event.payload.moduleId === 'productions') await seedPositions(unit)
})
