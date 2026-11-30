import type { SettlementLineRow, SettlementVersion } from '../../shared/views'

const TONES = { draft: 'neutral', proposed: 'info', agreed: 'success', queried: 'warning', approved: 'success', paid: 'success', superseded: 'neutral', void: 'neutral' } as const

/** What a settlement version's lines, balance and state say, for finance and the company alike (S2 to S4). */
export function useSettlementWords() {
  const { t } = useT()
  const { money } = useMoneyText()
  function lineLabel(line: SettlementLineRow): string {
    if (line.kind === 'company-share') return line.rateBp !== null ? t('companies.settlements.lines.share', { percent: line.rateBp / 100 }) : t('companies.settlements.lines.guarantee')
    if (['adjustment', 'charge', 'note'].includes(line.kind)) return line.label
    return t(`companies.settlements.lines.${line.kind}`)
  }
  /** Rule S4: how much below the exact share the line was rounded, in fractions of a penny. */
  function rounding(line: SettlementLineRow, currency: string): string | null {
    if (line.rateBp === null || line.ofMinor === null) return null
    const exact = Math.max(line.ofMinor, 0) * line.rateBp / 10_000 // not-policy: basis points in a whole
    const less = exact - line.amountMinor
    return less > 0 ? t('companies.settlements.rounded', { of: money(line.ofMinor, currency), less: `${less.toFixed(2)}p` }) : t('companies.settlements.of', { of: money(line.ofMinor, currency) })
  }
  const balanceWords = (v: SettlementVersion) => v.balanceMinor === 0
    ? t('companies.settlements.balance-none')
    : t(v.balanceMinor > 0 ? 'companies.settlements.balance-to-company' : 'companies.settlements.balance-by-company', { amount: money(Math.abs(v.balanceMinor), v.currency) })
  /** Who worked a version out, and the version it corrects (S10). */
  const preparedWords = (v: SettlementVersion) => [v.preparer ? t('companies.settlements.prepared-by', { name: v.preparer }) : null, v.corrects ? t('companies.settlements.corrects', { version: v.corrects }) : null].filter(Boolean).join('. ') || undefined
  const stateBadge = (v: SettlementVersion) => ({ label: t(`companies.settlements.states.${v.state}`), tone: TONES[v.state] })

  return { lineLabel, rounding, balanceWords, preparedWords, stateBadge }
}
