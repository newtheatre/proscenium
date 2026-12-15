// A claim's title, by its number.
import { first } from '#kit'
import { say } from '../../say'

export default {
  async resolve(id: string) {
    const row = await first<{ number: number }>('SELECT number FROM fundraising_claims WHERE id = ?', id)
    return row ? { title: say('fundraising.words.claim', { number: row.number }), to: `/console/fundraising/gift-aid/claims/${id}` } : null
  },
}
