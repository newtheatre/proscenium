// Finance's words on a screen in the theatre's language: a period's name and a tax rate.
import { periodName } from '../../shared/periods'
import { taxRate } from '../../shared/tax'

export function useFinanceWords() {
  const { t } = useT()
  const { language } = useDates()
  const period = (p: { startsOn: string, endsOn: string }) => periodName(p.startsOn, p.endsOn, language.value, (from, to) => t('core.dates.range', { from, to }))
  const rate = (basisPoints: number) => taxRate(basisPoints, language.value)
  return { period, rate }
}
