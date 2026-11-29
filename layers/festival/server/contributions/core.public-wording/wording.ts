// TT-9: a season with an announced or archived festival takes the festival's words on its public
// pages, from its row or, where it sets none, the wording settings.
import { first } from '#kit'
import type { PublicWording } from '#modules/core'
import { wordDefaults } from '../../festivals'

export default {
  async appliesTo(seasonId) {
    return !!await first('SELECT 1 FROM festival_festivals WHERE season_id = ? AND state IN (\'announced\', \'archived\')', seasonId)
  },
  async terms(seasonId) {
    const row = await first<{ event: string | null, events: string | null, festival: string | null }>('SELECT word_event AS event, word_events AS events, word_festival AS festival FROM festival_festivals WHERE season_id = ?', seasonId)
    const usual = await wordDefaults()
    return { production: row?.event ?? usual.event, productions: row?.events ?? usual.events, season: row?.festival ?? usual.festival }
  },
} satisfies PublicWording
