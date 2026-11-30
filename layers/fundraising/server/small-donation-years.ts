// Tax years and the top-up's arithmetic for the Small Donations Scheme (SD5, SD6), kept pure for tests.
export interface TaxYear { label: string, start: string, end: string }

const START = '04-06' // not-policy: HMRC's tax year starts on 6 April
export const MATCHING = 10 // not-policy: HMRC's matching rule, ten times the Gift Aid gifts
const CLAIM_WITHIN_YEARS = 2 // not-policy: HMRC's deadline, two years after the tax year ends

export function taxYearOf(day: string): TaxYear {
  const year = Number(day.slice(0, 4)) - (day.slice(5) < START ? 1 : 0) // not-policy: positions in an ISO date
  return { label: `${year}-${String((year + 1) % 100).padStart(2, '0')}`, start: `${year}-${START}`, end: `${year + 1}-04-05` }
}

export function yearOfLabel(label: string): TaxYear {
  return taxYearOf(`${label.slice(0, 4)}-${START}`)
}

/**
 * SD5: each pool of gifts (the general one, then one per community building) up to the cap, within the
 * matching limit less what earlier claims took for the year; then SD4's refunds come off.
 */
export function topUp(i: { poolsMinor: readonly number[], capMinor: number, matchingMinor: number, earlierMinor: number, owedBackMinor: number, ratePercent: number }) {
  const room = Math.max(0, Math.min(i.capMinor * i.poolsMinor.length, i.matchingMinor) - i.earlierMinor)
  const limited = Math.min(i.poolsMinor.reduce((s, p) => s + Math.min(p, i.capMinor), 0), room)
  const deductedMinor = Math.min(i.owedBackMinor, limited)
  const totalMinor = limited - deductedMinor
  return { deductedMinor, totalMinor, topupMinor: Math.floor(totalMinor * i.ratePercent / 100) } // not-policy: a percentage
}

/** SD6: a year's small donations are claimed within two years of its end. */
export function smallDeadline(day: string): string {
  const { end } = taxYearOf(day)
  return `${Number(end.slice(0, 4)) + CLAIM_WITHIN_YEARS}${end.slice(4)}`
}
