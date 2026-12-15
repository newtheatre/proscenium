// Allergens at the bar till: what the customer avoids is tapped once and kept for the sale. A product
// is never called free of anything: at best nothing of what they avoid is recorded for it.
import { answerVerdict, itemVerdict, type AllergenFacts, type Verdict } from '../../shared/allergen-verdict'
import { matrixAnswer } from '../../shared/allergen-matrix'
import type { Allergens, BarTillCatalogue, Option, Tile } from './useBarTillCatalogue'
import type { BarTillView } from './useBarTillView'

export type Tone = 'error' | 'warning' | 'success' | 'neutral'
const TONE_ICONS: Record<Tone, string> = { error: 'i-lucide-octagon-alert', warning: 'i-lucide-triangle-alert', success: 'i-lucide-check', neutral: 'i-lucide-circle-help' }
/** An answer as the shared verdict takes it: none recorded is not checked. */
const facts = (a: Allergens | undefined): AllergenFacts => a ?? { contains: [], mayContain: [], checked: false }
// Worst first, to judge a product on every one of its sizes.
const WORST: Verdict['kind'][] = ['contains', 'not-checked', 'may-contain', 'depends', 'none-listed']

/** What is said of a product or an option against what the customer avoids. */
function useAllergenWords(avoid: Ref<string[]>) {
  const { t } = useT()
  const names = (keys: string[]) => keys.map(k => t(`bar.allergen.${k}`)).join(', ')
  const hit = (keys: string[]) => keys.filter(k => !avoid.value.length || avoid.value.includes(k))
  // Judged on every one of its sizes against what the customer avoids (everything when nothing is
  // picked): something recorded in any size counts, and a size not checked leaves the product not checked.
  function verdict(list: (Allergens | undefined)[]): { tone: Tone, text: string, short: string } {
    const checked = list.filter((a): a is Allergens => !!a?.checked)
    const contains = [...new Set(checked.flatMap(a => hit(a.contains)))]
    const may = [...new Set(checked.flatMap(a => hit(a.mayContain)))].filter(k => !contains.includes(k))
    if (contains.length) return { tone: 'error', short: t('bar.desk.allergens.contains', { names: names(contains) }), text: [t('bar.desk.allergens.contains', { names: names(contains) }), may.length ? t('bar.desk.allergens.may-contain', { names: names(may) }) : ''].filter(Boolean).join(' ') }
    if (may.length) return { tone: 'warning', short: t('bar.desk.allergens.may-contain', { names: names(may) }), text: t('bar.desk.allergens.may-contain', { names: names(may) }) }
    if (!list.length || checked.length < list.length) return { tone: 'neutral', short: t('bar.desk.allergens.tile-not-checked'), text: t('bar.desk.allergens.not-checked') }
    if (checked.some(a => a.dependsOnChoice)) return { tone: 'warning', short: t('bar.desk.allergens.tile-depends'), text: t('bar.desk.allergens.depends') }
    return { tone: 'success', short: '', text: avoid.value.length ? t('bar.desk.allergens.none-of-these') : t('bar.desk.allergens.none') }
  }
  function noteOf(tile: Tile, checked: 'all' | 'some'): { tone: Tone, text: string } | null {
    if (avoid.value.length) return verdict(tile.items.map(i => i.allergens))
    if (checked === 'some') return { tone: 'neutral', text: t('bar.desk.allergens.not-checked') }
    return tile.items.some(i => i.allergens?.dependsOnChoice) ? { tone: 'warning', text: t('bar.desk.allergens.depends') } : null
  }
  const KIND_TEXT: Partial<Record<Verdict['kind'], string>> = { 'depends': 'bar.desk.allergens.tile-depends', 'not-checked': 'bar.desk.allergens.tile-not-checked' }
  function said(kind: Verdict['kind'], hits: string[]) {
    if (kind === 'contains') return t('bar.desk.allergens.contains', { names: names(hits) })
    if (kind === 'may-contain') return t('bar.desk.allergens.may-contain', { names: names(hits) })
    return t(KIND_TEXT[kind] ?? 'bar.desk.allergens.tile-not-checked')
  }
  return { noteOf, said }
}

export function useBarTillAllergens(catalogue: BarTillCatalogue, view: BarTillView, customer: { avoid: Ref<string[]>, refused: Ref<unknown> }) {
  const { cats, groupsOf, tiles, tops, sectionsOf } = catalogue
  const { layout, current, folder, subFolder } = view
  const hasAllergens = computed(() => cats.value.some(c => c.items.some(i => i.allergens)))
  const allergensOpen = ref(false)
  const { avoid, refused } = customer
  const { noteOf, said } = useAllergenWords(avoid)
  // The matrix's rows: the products in view, or all of them from the front of the till, under their
  // categories. While nothing is avoided a row's note says only what the squares cannot.
  const allergenSections = computed(() => {
    const inView = layout.value === 'folders'
      ? (subFolder.value ? [{ id: subFolder.value.id, heading: null, tiles: tiles(subFolder.value) }] : folder.value ? sectionsOf(folder.value, false) : null)
      : current.value ? sectionsOf(current.value, false) : null
    return (inView ?? tops.value.flatMap(c => sectionsOf(c, tops.value.length > 1))).filter(s => s.tiles.length).map(s => ({
      key: s.id,
      heading: s.heading,
      rows: s.tiles.map((tile) => {
        const answer = matrixAnswer(tile.items.map(i => i.allergens))
        return { key: tile.key, name: tile.name, ...answer, note: answer.checked === 'none' ? null : noteOf(tile, answer.checked) }
      }),
    }))
  })
  // While the customer's allergens are recorded, a tile says the worst its sizes hold of them by the
  // shared verdict (the public chart's), with what can be picked on each; nothing when none is listed.
  function mark(tile: Tile): { tone: Tone, text: string, icon: string } | null {
    if (!avoid.value.length || !hasAllergens.value) return null
    const verdicts = tile.items.flatMap(i => itemVerdict(avoid.value, { ...facts(i.allergens), dependsOnChoice: i.allergens?.dependsOnChoice }, groupsOf(i).map(g => ({ group: g.name, options: g.options.map(o => ({ label: o.label, allergens: facts(o.allergens) })) }))) ?? [])
    const kind = WORST.find(k => verdicts.some(v => v.kind === k))
    if (!kind || kind === 'none-listed') return null
    const hits = [...new Set(verdicts.filter(v => v.kind === kind).flatMap(v => v.hit))]
    const tone: Tone = kind === 'contains' ? 'error' : 'warning'
    return { tone, text: said(kind, hits), icon: kind === 'not-checked' ? TONE_ICONS.neutral : TONE_ICONS[tone] }
  }
  /** In the choice window: an option that holds something the customer avoids, or was never checked, says so. */
  function warns(o: Option): { tone: 'error' | 'warning', text: string } | null {
    if (!avoid.value.length || !hasAllergens.value) return null
    const v = answerVerdict(avoid.value, facts(o.allergens))
    if (v.kind === 'contains' || v.kind === 'may-contain') return { tone: v.kind === 'contains' ? 'error' : 'warning', text: said(v.kind, v.hit) }
    return v.kind === 'not-checked' ? { tone: 'warning', text: said('not-checked', []) } : null
  }
  // An option is picked for the customer only when none of what they avoid is listed for it, and
  // nothing age-restricted while a refusal stands.
  const fits = (o: Option) => (!avoid.value.length || answerVerdict(avoid.value, facts(o.allergens)).kind === 'none-listed') && !(refused.value && o.ageRestricted)
  return { hasAllergens, allergensOpen, avoid, allergenSections, mark, warns, fits }
}
