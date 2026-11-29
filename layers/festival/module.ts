// Festival (module `festival`; docs/specs/festival): a season run as a festival, with its days, a
// public timetable and its own words. This file grows with the build; it declares what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, setting, task } from '#kit'
import { tables } from './server/db/schema'

const change = 'festival.settings.manage'
const festival = z.object({ festivalId: z.string(), seasonId: z.string() })

export default defineModule({
  id: 'festival',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,

  // Part 6. A festival's own words are columns on its row; these are the words when it sets none.
  settings: defineSettings('festival', {
    'wording.event': setting.text({ default: 'event', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'wording.events': setting.text({ default: 'events', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'wording.festival': setting.text({ default: 'festival', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'timetable.next-window': setting.duration({ default: '1h', min: '15m', max: '3h', change, audience: 'public', quotable: true }),
  }),

  records: defineRecords('festival', {
    festival: { table: 'festival_festivals', parent: 'core.season' },
  }),

  // Part 6. A festival is managed on its season, so a festival's director need not manage every season.
  abilities: defineAbilities('festival', {
    'festival.manage': ability({ on: 'core.season', implies: ['timetable.preview'] }),
    'timetable.preview': ability({ on: 'core.season', audit: false }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  events: {
    announces: {
      'festival.festival.announced': event({ version: 1, payload: festival, internal: false }),
      'festival.festival.archived': event({ version: 1, payload: festival, internal: false }),
    },
    // FS-4: archiving a season archives its festival.
    listens: { 'core.season.archived': 'season-archived' },
  },

  tasks: {
    // FS-2: announces each festival that opens at a set time once that time has passed.
    'festival.open-timetables': task({ every: '5m' }),
  },

  contributes: {
    'core.navigation': [
      { id: 'festival.festivals', menu: 'console', group: 'programme', section: 'everyday', to: '/console/festival', match: '/console/festival', icon: 'i-lucide-tent', ability: ['festival.festival.manage', 'festival.timetable.preview'], order: 15 },
    ],
    'core.record-resolver': [{ id: 'festival.festival', file: 'festival' }],
    'core.public-wording': [{ id: 'festival.wording', file: 'wording' }],
    'core.health-check': [
      { id: 'festival.days-outside-season', file: 'days-outside-season' },
      { id: 'festival.no-columns', file: 'no-columns' },
    ],
  },
})
