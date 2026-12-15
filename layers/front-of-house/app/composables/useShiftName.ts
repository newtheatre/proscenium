// A shift as a person names it: the duty and the show, else the duty and the occasion, else the duty alone.
export interface NamedShift { dutyName: string, productionTitle: string | null, title: string | null }

export function useShiftName() {
  const { t } = useT()
  return (s: NamedShift) => s.productionTitle
    ? t('front-of-house.shift.of-show', { duty: s.dutyName, show: s.productionTitle })
    : s.title ? t('front-of-house.shift.of-occasion', { duty: s.dutyName, title: s.title }) : s.dutyName
}
