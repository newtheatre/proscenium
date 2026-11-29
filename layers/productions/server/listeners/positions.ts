// Productions was switched on: seed the theatre's positions (PD-01), then the Main house play template
// that names them (PD-11). Seeding twice adds nothing.
import { defineListener } from '#kit'
import { seedPositions } from '../positions'
import { seedTemplate } from '../templates'

export default defineListener(async (event, unit) => {
  if (event.payload.moduleId !== 'productions') return
  await seedPositions(unit)
  seedTemplate(unit)
})
