// FIN-07: invoices and bills by their own tax point (I-46), in place of their postings' dates, and
// bad debt relief by the day it was claimed (I-45).
import { ownByPayment, ownBySupply, reliefClaimed } from '../../vat'

const lines = (rows: { code: string, net: number, tax: number }[]) => rows.map(r => ({ code: r.code, netMinor: r.net, taxMinor: r.tax }))

export default {
  async figures({ from, to, scheme }: { from: string, to: string, scheme: 'standard' | 'cash' }) {
    const own = scheme === 'cash' ? ownByPayment : ownBySupply
    return { sales: lines(await own('out', from, to)), purchases: lines(await own('in', from, to)), otherInputMinor: await reliefClaimed(from, to) }
  },
}
