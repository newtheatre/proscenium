// An exchange to dearer tickets sent to the till from a booking's page (`?exchange=`): the
// difference is all the box office panel holds. Anything else in the address is no exchange.

export interface TillExchange { orderId: string, reference: string, performanceId: string, lines: { lineId: string, bandId: string, ticketTypeId: string }[], expectedDifferenceMinor: number }

export function readTillExchange(value: unknown): TillExchange | null {
  if (typeof value !== 'string') return null
  try {
    const parsed = JSON.parse(value) as TillExchange
    return parsed && typeof parsed.orderId === 'string' && Array.isArray(parsed.lines) && Number.isInteger(parsed.expectedDifferenceMinor) ? parsed : null
  }
  catch {
    return null
  }
}
