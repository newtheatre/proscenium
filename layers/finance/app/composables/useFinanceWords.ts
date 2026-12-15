// Finance's words on a screen in the theatre's language: a period's name, a tax rate and a kind of
// posting, as a label and as it reads inside a sentence ("the sale of 3 Dec").
import { periodName } from '../../shared/periods'
import { taxRate } from '../../shared/tax'

export function useFinanceWords() {
  const { t } = useT()
  const { language, monthYear, monthBrief, day, addDays } = useDates()
  const period = (p: { startsOn: string, endsOn: string }) => periodName(p.startsOn, p.endsOn, { monthYear, monthBrief, day, addDays, range: (from, to) => t('core.dates.range', { from, to }) })
  const rate = (basisPoints: number) => taxRate(basisPoints, language.value)
  const kind = (k: string) => t(`finance.screens.ledger.kinds.${k}`)
  const kindInSentence = (k: string) => t(`finance.screens.ledger.kind-in-sentence.${k}`)
  return { period, rate, kind, kindInSentence }
}
