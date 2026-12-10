// The console's four sections (UI-50): the platform's groups in each, and the rule that gives a
// theatre's own group a section. Pure, so the server names a group's section and the sidebar heads it.

/** The sections in order, each with its platform groups in their fixed order. */
export const CONSOLE_SECTIONS = {
  shows: ['tonight', 'programme', 'box-office', 'front-of-house', 'bar'],
  people: ['people', 'membership', 'training', 'governance'],
  building: ['venues', 'spaces', 'inventory'],
  office: ['money', 'communications', 'forms', 'reports', 'system'],
} as const

export type ConsoleSection = keyof typeof CONSOLE_SECTIONS

const SECTIONS = Object.keys(CONSOLE_SECTIONS) as ConsoleSection[]
const PLATFORM = new Map<string, ConsoleSection>(SECTIONS.flatMap(s => CONSOLE_SECTIONS[s].map(id => [id, s] as const)))

/**
 * A group's section: a platform group's own; a theatre's group placed `before` or `after` another
 * takes that one's; anything else is in Office, which is where `orderGroups` puts it, last.
 */
export function sectionOf(id: string, declared: readonly { id: string, before?: string, after?: string }[]): ConsoleSection {
  const seen = new Set<string>()
  let at: string | undefined = id
  while (at && !seen.has(at)) {
    seen.add(at)
    const own = PLATFORM.get(at)
    if (own) return own
    const decl = declared.find(g => g.id === at)
    at = decl?.before ?? decl?.after
  }
  return 'office'
}

/** The groups collected by section, in the sections' order; a section with no group is left out. */
export function bySection<G extends { id: string, section?: ConsoleSection }>(groups: readonly G[]): { section: ConsoleSection, groups: G[] }[] {
  return SECTIONS
    .map(section => ({ section, groups: groups.filter(g => (g.section ?? sectionOf(g.id, [])) === section) }))
    .filter(s => s.groups.length)
}
