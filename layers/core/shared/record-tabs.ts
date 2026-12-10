// How a record page's tabs are arranged once other modules' `core.record-tab` contributions that
// name a group (`within`) are drawn as sections of the owner's tab of that id (UI-46).

export interface OwnTab {
  id: string
  label: string
  /** A group with no content of its own: absent unless a section the viewer may open lands in it. */
  sectionsOnly?: boolean
  /** Its label while another module's section is drawn in it ("Dates and tickets"). */
  labelWithSections?: string
}

export interface PlacedTab { id: string, label: string, within?: string, count?: number }

export interface ArrangedTab<C extends PlacedTab> {
  id: string
  label: string
  count?: number
  /** Set for another module's tab of its own; absent for the owner's. */
  contributed?: C
  sections: C[]
}

/** The owner's tabs first, then other modules' own tabs; a contribution naming a group the page lacks stays a tab. */
export function arrangeRecordTabs<C extends PlacedTab>(own: OwnTab[], contributed: C[]): ArrangedTab<C>[] {
  const groups = new Set(own.map(tab => tab.id))
  const sectionsOf = (id: string) => contributed.filter(c => c.within === id)
  const owned = own.flatMap((tab) => {
    const sections = sectionsOf(tab.id)
    if (tab.sectionsOnly && !sections.length) return []
    const counts = sections.flatMap(s => s.count === undefined ? [] : [s.count])
    const label = sections.length && tab.labelWithSections ? tab.labelWithSections : tab.label
    return [{ id: tab.id, label, count: counts.length ? counts.reduce((a, b) => a + b, 0) : undefined, sections }]
  })
  const loose = contributed.filter(c => !c.within || !groups.has(c.within))
  return [...owned, ...loose.map(c => ({ id: c.id, label: c.label, count: c.count, contributed: c, sections: [] }))]
}

/** The tab to open for `?tab=`: the tab itself, the group now holding a section of that id, or the first. */
export function tabHolding(tabs: ArrangedTab<PlacedTab>[], requested: unknown): string | undefined {
  const holder = tabs.find(tab => tab.id === requested || tab.sections.some(s => s.id === requested))
  return (holder ?? tabs[0])?.id
}
