// The bar's section of the night report: what each outlet took for the performance, less refunds, and
// how many sales were refused, and any floating tabs written off. Amounts are minor units with the currency code as their unit.
import { refusals, takingsByOutlet, writtenOffTabs } from '../../takings'

export default {
  label: 'bar.report.section',
  order: 70, // not-policy: its place among the other modules' parts
  async compile(performanceId: string) {
    const outlets = await takingsByOutlet({ performance: performanceId })
    const lines: { label: string, value: string | number, unit?: string }[] = []
    for (const currency of [...new Set(outlets.map(o => o.currency))]) {
      lines.push({ label: 'bar.report.takings', value: outlets.filter(o => o.currency === currency).reduce((sum, o) => sum + o.amountMinor, 0), unit: currency })
    }
    for (const o of outlets) lines.push({ label: o.outlet, value: o.amountMinor, unit: o.currency })
    lines.push({ label: 'bar.report.refusals', value: await refusals({ performance: performanceId }) })
    for (const w of await writtenOffTabs({ performance: performanceId })) lines.push({ label: 'bar.report.written-off', value: w.amountMinor, unit: w.currency })
    return lines
  },
}
