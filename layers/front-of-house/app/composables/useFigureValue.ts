// How a figure or a report line from another module reads (front-of-house.tonight-figure and
// front-of-house.report-section): a label is translated when the catalogue has it and shown as given
// otherwise (a till's name), and a value whose unit is a currency code is money in minor units.
export function useFigureValue() {
  const { t, te } = useT()
  const { money, isCurrency } = useMoneyText()
  const label = (text: string) => (te(text) ? t(text) : text)
  function value(v: string | number | null, unit?: string): string {
    if (v === null) return t('front-of-house.figure.unavailable')
    if (typeof v === 'number' && isCurrency(unit)) return money(v, unit)
    return unit ? `${v} ${unit}` : String(v)
  }
  return { label, value }
}
