// TT-13: what each site shape puts on the front page, for the confirmation of festival.site.shape.
import { defineRoute, wordsFrom } from '#kit'
import { currentFestival } from '../../../site'
import catalogue from '../../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

export default defineRoute({ ability: 'festival.settings.manage', rateLimit: 'default' }, async () => {
  const festival = await currentFestival()
  return {
    notes: {
      theatre: say('festival.site.shape-note.theatre'),
      festival: festival ? say('festival.site.shape-note.festival', { festival: festival.name }) : say('festival.site.shape-note.none'),
    },
  }
})
