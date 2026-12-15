// Ties the rules cannot break (C5): a lot already drawn answers; otherwise the count stops and asks.
import type { TieDraw, TieNeeded } from '../points/method'

export class NeedTie extends Error {
  constructor(readonly tie: TieNeeded) {
    super('A tie needs a lot')
  }
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x))

/** The option the lot favoured among these at this stage, or a stop asking for one. */
export function lot(ties: TieDraw[], tie: TieNeeded): string {
  const among = [...tie.among].sort()
  const draw = ties.find(t => t.stage === tie.stage && sameSet(t.among, among) && among.includes(t.chosen))
  if (!draw) throw new NeedTie({ ...tie, among })
  return draw.chosen
}

/** Of a tied set, the one a run of lots leaves last: each draw keeps one, so the last is the loser. */
export function lotLoser(ties: TieDraw[], tie: TieNeeded): string {
  let left = [...tie.among]
  while (left.length > 1) {
    const kept = lot(ties, { ...tie, among: left })
    left = left.filter(id => id !== kept)
  }
  return left[0]!
}
