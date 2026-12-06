// FIN-07 and ruling R8: under cash accounting claims count their input VAT as they are paid; under
// standard accounting their approval postings count by the ledger.
import { paidVat } from '../../claim-vat'

export default {
  async figures({ from, to, scheme }: { from: string, to: string, scheme: 'standard' | 'cash' }) {
    return scheme === 'cash' ? { sales: [], purchases: await paidVat(from, to) } : null
  },
}
