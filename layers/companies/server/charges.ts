// Charges from other modules on a settlement (rule S2, CO-44): each contributor's lines for the engagement,
// owed by the company, posted as hire income (M1). One already on another engagement's live settlement is left off.
import { all, usePoint } from '#kit'
import type { Engagement } from './engagements'
import type { ChargeLine, SettlementCharge } from './points/settlement-charge'

export interface ChargeDraft { kind: 'charge', label: string, amountMinor: number, sourceRef: string }

export async function chargeLines(engagement: Engagement): Promise<ChargeDraft[]> {
  const found = await usePoint<SettlementCharge>('companies.settlement-charge')
  const offered: ChargeLine[] = (await Promise.all(found.map(c => c.value.lines({ id: engagement.id, companyId: engagement.companyId, productionId: engagement.productionId, currency: engagement.currency })))).flat()
  const lines = offered.filter(l => Number.isSafeInteger(l.amountMinor) && l.amountMinor > 0)
  if (!lines.length) return []
  const taken = new Set((await all<{ ref: string }>(`SELECT l.source_ref AS ref FROM companies_settlement_lines l JOIN companies_settlements s ON s.id = l.settlement_id
    WHERE l.source_ref IN (SELECT value FROM json_each(?)) AND s.engagement_id <> ? AND s.state NOT IN ('superseded', 'void')`, JSON.stringify(lines.map(l => l.sourceRef)), engagement.id)).map(r => r.ref))
  return lines.filter(l => !taken.has(l.sourceRef)).map(l => ({ kind: 'charge', label: l.label, amountMinor: -l.amountMinor, sourceRef: l.sourceRef }))
}
