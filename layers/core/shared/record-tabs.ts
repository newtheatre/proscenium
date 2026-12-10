// How a record page's tabs are arranged once other modules' `core.record-tab` contributions that
// name a group (`within`) are drawn as sections of the owner's tab of that id (UI-46), and one that
// `replaces` an owner's tab stands in its place (UI-47).

export interface OwnTab {
  id: string
  label: string
  /** A group with no content of its own: absent unless a section the viewer may open lands in it. */
  sectionsOnly?: boolean
  /** Its label while another module's section is drawn in it ("Dates and tickets"). */
  labelWithSections?: string
}

export interface PlacedTab { id: string, label: string, within?: string, replaces?: string, count?: number }

export interface ArrangedTab<C extends PlacedTab> {
  id: string
  label: string
  count?: number
  /** Set for another module's tab of its own; absent for the owner's. */
  contributed?: C
  sections: C[]
  /** The owner's tab a contribution stands in for, so a link to that tab still opens. */
  replaced?: string
}

/** The owner's tabs first, then other modules' own tabs; a contribution naming a group the page lacks stays a tab. */
export function arrangeRecordTabs<C extends PlacedTab>(own: OwnTab[], contributed: C[]): ArrangedTab<C>[] {
  const groups = new Set(own.map(tab => tab.id))
  // The first contribution to name an owner's tab takes its place; any later one stays a tab.
  const takers = new Map<string, C>()
  for (const c of contributed) if (c.replaces && groups.has(c.replaces) && !takers.has(c.replaces)) takers.set(c.replaces, c)
  const taking = new Set(takers.values())
  const sectionsOf = (id: string) => contributed.filter(c => c.within === id && !taking.has(c))
  const owned = own.flatMap((tab): ArrangedTab<C>[] => {
    const sections = sectionsOf(tab.id)
    const taker = takers.get(tab.id)
    if (taker) return [{ id: taker.id, label: taker.label, count: taker.count, contributed: taker, sections, replaced: tab.id }]
    if (tab.sectionsOnly && !sections.length) return []
    const counts = sections.flatMap(s => s.count === undefined ? [] : [s.count])
    const label = sections.length && tab.labelWithSections ? tab.labelWithSections : tab.label
    return [{ id: tab.id, label, count: counts.length ? counts.reduce((a, b) => a + b, 0) : undefined, sections }]
  })
  const loose = contributed.filter(c => !taking.has(c) && (!c.within || !groups.has(c.within)))
  return [...owned, ...loose.map(c => ({ id: c.id, label: c.label, count: c.count, contributed: c, sections: [] }))]
}

/** The tab to open for `?tab=`: the tab itself, the one standing in for it, the group now holding a section of that id, or the first. */
export function tabHolding(tabs: ArrangedTab<PlacedTab>[], requested: unknown): string | undefined {
  const holder = tabs.find(tab => tab.id === requested || tab.replaced === requested || tab.sections.some(s => s.id === requested))
  return (holder ?? tabs[0])?.id
}
