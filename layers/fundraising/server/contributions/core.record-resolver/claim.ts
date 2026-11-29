// A claim's title, by its number.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ number: number }>('SELECT number FROM fundraising_claims WHERE id = ?', id)
    return row ? { title: `Gift Aid claim ${row.number}`, to: `/console/fundraising/gift-aid/claims/${id}` } : null
  },
}
