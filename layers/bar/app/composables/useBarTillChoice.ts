// The bar till's choice window (BarTillChoices): sizes at the top, then each group with its usual
// choice picked already, so the common order is one more press.
import type { Choice, Group, Item, Option, Tile } from './useBarTillCatalogue'

export const SHORT = 6 // not-policy: how many options a group shows before "More"

interface ChoiceRules {
  groupsOf: (i: Item) => Group[]
  /** Whether an option may be picked for the customer (allergens they avoid, a standing refusal). */
  fits: (o: Option) => boolean
  refused: () => boolean
}

export function useBarTillChoice(tile: Ref<Tile | null>, rules: ChoiceRules) {
  const { t } = useT()
  const { groupsOf, fits } = rules
  const choosing = ref<{ item: Item, picks: Choice[], open: Record<string, boolean>, search: Record<string, string> } | null>(null)
  // The usual choice of each group, unless it does not fit: then a required group starts on the first
  // option that does, or on nothing, so the seller picks; an optional one starts on nothing.
  const defaults = (i: Item): Choice[] => groupsOf(i).flatMap((g) => {
    const usual = g.options.find(o => o.key === g.defaultKey)
    if (!usual) return []
    if (fits(usual)) return [{ groupId: g.id, key: usual.key }]
    const instead = g.required ? g.options.find(fits) : undefined
    return instead ? [{ groupId: g.id, key: instead.key }] : []
  })
  watch(tile, (next) => {
    const first = next?.items[0]
    choosing.value = first ? { item: first, picks: defaults(first), open: {}, search: {} } : null
  }, { immediate: true })
  /** What the choice window says about what is picked: the usual choice, or why it was left out. */
  function choiceHelp(i: Item): string {
    const passedOver = groupsOf(i).map(g => g.options.find(o => o.key === g.defaultKey)).filter((o): o is Option => !!o && !fits(o))
    if (!passedOver.length) return t('bar.desk.choices.help')
    return t(passedOver.some(o => rules.refused() && o.ageRestricted) ? 'bar.desk.choices.help-refused' : 'bar.desk.choices.help-avoided')
  }
  function resize(i: Item) {
    const c = choosing.value!
    // A size may offer other groups: keep the picks it still offers, and its defaults for the rest.
    const kept = c.picks.filter(p => (i.groupIds ?? []).includes(p.groupId))
    c.picks = [...kept, ...defaults(i).filter(d => !kept.some(p => p.groupId === d.groupId))]
    c.item = i
  }
  const isPicked = (g: Group, o: Option) => !!choosing.value?.picks.some(p => p.groupId === g.id && p.key === o.key)
  function toggle(g: Group, o: Option) {
    const c = choosing.value!
    const mine = c.picks.filter(p => p.groupId === g.id)
    const others = c.picks.filter(p => p.groupId !== g.id)
    if (mine.some(p => p.key === o.key)) {
      // A required group of one always holds a pick.
      if (g.required && mine.length === 1) return
      c.picks = [...others, ...mine.filter(p => p.key !== o.key)]
    }
    else if (g.maxPicks === 1) c.picks = [...others, { groupId: g.id, key: o.key }]
    else if (mine.length < g.maxPicks) c.picks = [...c.picks, { groupId: g.id, key: o.key }]
  }
  /** The options a group shows: all of a short one; of a long one the first few, with what is picked, until "More" or a search. */
  function shownOptions(g: Group): Option[] {
    const c = choosing.value!
    if (g.options.length <= SHORT) return g.options
    if (!c.open[g.id]) {
      const chosen = g.options.filter(o => isPicked(g, o))
      return [...chosen, ...g.options.filter(o => !chosen.includes(o))].slice(0, Math.max(SHORT - 1, chosen.length))
    }
    const q = (c.search[g.id] ?? '').trim().toLowerCase()
    return q ? g.options.filter(o => o.label.toLowerCase().includes(q)) : g.options
  }
  const missing = computed(() => !!choosing.value && groupsOf(choosing.value.item).some(g => g.required && !choosing.value!.picks.some(p => p.groupId === g.id)))
  return { choosing, choiceHelp, resize, isPicked, toggle, shownOptions, missing }
}
