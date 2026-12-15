// A sponsor as who an invoice is made out to: their name and the contact's address for the invoice.
import { first } from '#kit'

export default {
  async details(id: string) {
    const s = await first<{ name: string, email: string | null }>('SELECT sponsor_name AS name, contact_email AS email FROM fundraising_sponsorships WHERE id = ?', id)
    return s ? { name: s.name, address: '', email: s.email, taxNumber: null } : null
  },
}
