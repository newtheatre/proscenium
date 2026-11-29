// Contract for companies.engagement-panel (spec part 4): a block of another module's own on an
// engagement's page, for the company's contacts and for staff alike, such as Festival's information.

/** What a panel is told of the engagement: its production and season, never the deal. */
export interface PanelEngagement {
  id: string
  kind: string
  productionId: string | null
  seasonId: string | null
}

export interface EngagementPanel {
  /** The section's heading, as a translation key. */
  label: string
  /** A component in a layer's app/engagement-panels folder, given what `read` returned as `data`. */
  component: string
  /** Lowest first. */
  order?: number
  /** Whether the engagement has anything to show: one cheap read. */
  appliesTo: (engagement: PanelEngagement) => Promise<boolean>
  /** The panel's data. Companies has already checked the viewer may see the engagement, so it is shown to them as it is. */
  read: (engagement: PanelEngagement) => Promise<unknown>
}
