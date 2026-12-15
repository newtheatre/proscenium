// The panels other modules add to an engagement's page (part 4). A contributor that fails is left
// out, so the engagement's own page always shows.
import { first, usePoint } from '#kit'
import type { EngagementPanel, PanelEngagement } from './points/engagement-panel'

export interface ShownPanel { id: string, label: string, component: string, data: unknown }

async function shown(id: string, panel: EngagementPanel, engagement: PanelEngagement): Promise<ShownPanel | null> {
  try {
    if (!await panel.appliesTo(engagement)) return null
    return { id, label: panel.label, component: panel.component, data: await panel.read(engagement) }
  }
  catch {
    return null
  }
}

/** The engagement's panels in order; its season is the production's when it has one. */
export async function panelsFor(engagementId: string): Promise<ShownPanel[]> {
  const engagement = await first<PanelEngagement>(`SELECT e.id, e.kind, e.production_id AS productionId, coalesce(p.season_id, e.season_id) AS seasonId
    FROM companies_engagements e LEFT JOIN core_productions p ON p.id = e.production_id WHERE e.id = ?`, engagementId)
  if (!engagement) return []
  const panels = (await usePoint<EngagementPanel>('companies.engagement-panel')).sort((a, b) => (a.value.order ?? 0) - (b.value.order ?? 0))
  const found = await Promise.all(panels.map(p => shown(p.id, p.value, engagement)))
  return found.filter((p): p is ShownPanel => p !== null)
}
