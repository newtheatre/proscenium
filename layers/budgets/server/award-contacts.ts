// The company's side of a funding award (BC-39): Companies says who acts for a company through
// budgets.award-company, and those contacts are told of an offer. Off, or Companies off: nobody.
import { moneyInWords, usePoint, type UnitView } from '#kit'
import { notify } from '#modules/core'
import { formatDay } from './money'
import type { AwardCompany } from './points/award-company'

const answerer = async (): Promise<AwardCompany | undefined> => (await usePoint<AwardCompany>('budgets.award-company'))[0]?.value

/** The companies the account acts for, through Companies. */
export async function companiesOf(accountId: string | null | undefined): Promise<Set<string>> {
  const point = await answerer()
  return new Set(accountId && point ? await point.companiesOf(accountId) : [])
}

/** Tells the company's contacts of an offer, with the day to answer by; a reminder passes a key so it goes once. */
export async function tellContacts(unit: UnitView, award: { id: string, companyId: string, companyName: string | null, title: string, amountMinor: number, currency: string }, respondBy: string, dedupeKey?: string): Promise<void> {
  const to = await (await answerer())?.contacts(award.companyId) ?? []
  if (!to.length) return
  await notify(unit, 'budgets.award-offered', {
    to,
    variables: { company: award.companyName ?? ' ', title: award.title, amount: await moneyInWords(award.amountMinor, award.currency), respond: await formatDay(respondBy), link: `/account/funding/${award.id}` },
    subject: ['budgets.award', award.id],
    ...(dedupeKey ? { dedupeKey } : {}),
  })
}
