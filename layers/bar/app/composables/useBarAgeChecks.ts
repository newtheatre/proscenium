// The refusals register (S15): its rows, the managers' signatures, and how an outcome is said.

export type AgeCheckOutcome = 'not_needed' | 'id_checked' | 'self_attested' | 'refused'
export interface AgeCheckRow { id: string, at: number, outlet: string, outcome: AgeCheckOutcome, reason: string | null, product: string | null, scope: 'restricted' | 'all' | null, idType: string | null, by: string, sale: string | null, description: string | null }
export interface AgeCheckReview { id: string, outlet: string | null, fromDay: string, toDay: string, refusals: number, by: string, at: number }

const OUTCOME_TONES = { refused: 'warning', id_checked: 'success', not_needed: 'neutral', self_attested: 'neutral' } as const

// Every outcome is a StatusBadge: a refusal stands out, an ID seen is done, the rest saw no ID.
export const barAgeCheckOutcomeTone = (o: AgeCheckOutcome) => OUTCOME_TONES[o]

export function useBarAgeCheckWords() {
  const { t } = useT()
  const idTypeLabel = (id: string) => t(`bar.desk.id-types.${id}`)
  const outcomeLabel = (o: AgeCheckOutcome) => t(`bar.screens.age-checks.outcome.${o}`)
  return { idTypeLabel, outcomeLabel }
}
