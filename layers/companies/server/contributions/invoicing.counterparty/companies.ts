// A company as who an invoice or bill is made out to: its legal name, address, invoice email and VAT number.
import { first } from '#kit'

export default {
  async details(id: string) {
    const c = await first<{ name: string, address: string | null, postcode: string | null, email: string | null, taxNumber: string | null }>(`SELECT coalesce(nullif(legal_name, ''), name) AS name,
      address, postcode, invoice_email AS email, tax_number AS taxNumber FROM companies_companies WHERE id = ?`, id)
    return c ? { name: c.name, address: [c.address, c.postcode].filter(Boolean).join('\n'), email: c.email, taxNumber: c.taxNumber } : null
  },
}
