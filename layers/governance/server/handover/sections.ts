// Contributed sections (H3): read live while a pack is open, then rendered once and frozen when it is
// marked ready. A section that throws, or breaks the contract, is "Not available" and blocks nothing.
import { all, can, log, nowMs, usePoint } from '#kit'
import type { Actor, UnitView } from '#kit'
import type { HandoverBlock } from '../../shared/governance'
import type { HandoverSection } from '../points/handover-section'
import { addDays } from '../term-dates'
import { checkBlocks } from './blocks'
import type { PackRow } from './packs'

export interface SectionView { section: string, label: string, blocks: HandoverBlock[] | null, takenAt: number | null }

/** The committee year a pack hands over from: the year before `yearFrom`, to the day before it. */
export function committeeYear(yearFrom: string): { from: string, to: string } {
  const from = `${Number(yearFrom.slice(0, 4)) - 1}${yearFrom.slice(4)}` // not-policy: one calendar year back
  return { from, to: addDays(yearFrom, -1) }
}

async function sections() {
  return (await usePoint<HandoverSection>('governance.handover-section')).sort((a, b) => a.value.order - b.value.order)
}

export async function renderSection(section: HandoverSection, pack: Pick<PackRow, 'postId' | 'yearFrom'>): Promise<HandoverBlock[] | null | undefined> {
  try {
    const out = await section.render({ postId: pack.postId, committeeYear: committeeYear(pack.yearFrom) })
    return out ? checkBlocks(out.blocks) : undefined
  }
  catch (error) {
    log.warn('governance.handover.section-failed', { error: String(error) })
    return null
  }
}

/** Every section as it stands now; undefined (nothing for this post) is left out. */
export async function renderSections(pack: Pick<PackRow, 'postId' | 'yearFrom'>): Promise<{ section: string, label: string, ability?: string, blocks: HandoverBlock[] | null }[]> {
  const out = []
  for (const s of await sections()) {
    const blocks = await renderSection(s.value, pack)
    if (blocks !== undefined) out.push({ section: s.id, label: s.value.label, ability: s.value.ability, blocks })
  }
  return out
}

/** H3: the sections stored with the pack, so later changes do not move them. */
export async function freezeSections(unit: UnitView, pack: PackRow): Promise<void> {
  const at = nowMs()
  for (const s of await renderSections(pack)) {
    unit.add({ sql: 'INSERT INTO governance_handover_sections (pack_id, section, blocks, taken_at) VALUES (?, ?, ?, ?)', params: [pack.id, s.section, s.blocks ? JSON.stringify(s.blocks) : null, at] })
  }
}

async function visible(actor: Actor, postId: string, ability?: string): Promise<boolean> {
  return !ability || (await can(actor, ability as never, ['governance.post', postId])).allowed
}

/** What a reader sees: frozen sections once ready, live ones while open, each behind its ability. */
export async function sectionsFor(actor: Actor, pack: PackRow): Promise<SectionView[]> {
  const declared = new Map((await sections()).map(s => [s.id, s.value]))
  const rows = pack.state === 'open'
    ? (await renderSections(pack)).map(s => ({ ...s, takenAt: null }))
    : (await all<{ section: string, blocks: string | null, takenAt: number }>('SELECT section, blocks, taken_at AS takenAt FROM governance_handover_sections WHERE pack_id = ? ORDER BY section', pack.id))
        .map(r => ({ section: r.section, label: declared.get(r.section)?.label ?? r.section, ability: declared.get(r.section)?.ability, blocks: r.blocks ? JSON.parse(r.blocks) as HandoverBlock[] : null, takenAt: r.takenAt }))
  const shown = await Promise.all(rows.map(r => visible(actor, pack.postId, r.ability)))
  return rows.filter((_, i) => shown[i]).map(({ ability: _ability, ...r }) => r)
}
