// Funding awards as a company's contacts see them (BC-39): the awards offered to companies they act
// for, and their answer before the day to answer by. Drafts and withdrawn offers never show.
import { refuse, today, type Actor, type UnitView } from '#kit'
import { companiesOf } from './award-contacts'
import { listAwards, moveAward, requireAward, type Award } from './awards'

const SHOWN = new Set(['offered', 'accepted', 'declined', 'closed'])

export interface MyAward {
  id: string
  title: string
  companyName: string | null
  productionTitle: string
  amountMinor: number
  claimedMinor: number
  currency: string
  paidAs: Award['paidAs']
  conditions: string | null
  claimBy: string | null
  respondBy: string | null
  state: Award['state']
}

const view = (a: Award): MyAward => ({
  id: a.id, title: a.title, companyName: a.companyName, productionTitle: a.productionTitle, amountMinor: a.amountMinor, claimedMinor: a.claimedMinor,
  currency: a.currency, paidAs: a.paidAs, conditions: a.conditions, claimBy: a.claimBy, respondBy: a.respondBy, state: a.state,
})

/** The awards to the companies this person acts for, offered first. */
export async function myAwards(actor: Actor): Promise<MyAward[]> {
  const mine = await companiesOf(actor.accountId)
  if (!mine.size) return []
  return (await listAwards()).filter(a => mine.has(a.companyId) && SHOWN.has(a.state)).map(view)
}

/** One award to a company this person acts for; anyone else is told there is no such award. */
export async function requireMyAward(actor: Actor, id: string | undefined): Promise<Award> {
  const award = await requireAward(id)
  if (!SHOWN.has(award.state) || !(await companiesOf(actor.accountId)).has(award.companyId)) refuse('core.not-found', 'There is no such award.', { status: 404 })
  return award
}

export const myView = view

/** A contact accepts or declines an offer, by the day to answer by; a lump sum accepted is claimed at once (BC-40). */
export async function answerAward(unit: UnitView, actor: Actor, award: Award, input: { answer: 'accept' | 'decline', note: string | null }): Promise<void> {
  if (award.state !== 'offered') refuse('budgets.award.wrong-state', 'This award has already been answered.', { status: 409, detail: { state: award.state } })
  if (award.respondBy && award.respondBy < await today()) refuse('budgets.award.too-late', 'The day to answer this offer has passed.', { status: 409, remedy: 'Ask the theatre whether the offer still stands.' })
  await moveAward(unit, actor, award, { step: input.answer, note: input.note })
}
