// Choices (Bar specification, tab 10): shared groups such as Spirit, Mixer or Milk, as Products'
// Choices section reads them, and how a group and an option are described.

export type ChoiceSource = 'options' | 'mixers'
export type MixerPricing = 'included' | 'fixed' | 'own_price'
export interface ChoiceOption { key: string, label: string, deltaMinor: number, ageRestricted: boolean, optionId: string | null }
export interface ChoiceGroup { id: string, name: string, source: ChoiceSource, required: boolean, maxPicks: number, defaultKey: string | null, mixerPricing: MixerPricing | null, mixerFixedMinor: number | null, active: boolean, options: ChoiceOption[] }
export interface ChoiceAllergens { contains: string[], mayContain: string[], checked: boolean }
export interface ChoicesPage { groups: ChoiceGroup[], mixers: { key: string, label: string }[], canAllergens: boolean, allergens: Record<string, ChoiceAllergens>, allergensFromStock: string[], canStock: boolean, stockItems: { id: string, name: string }[], stockOf: Record<string, string> }

export function useBarChoiceWords(money: (minor: number) => string, page: () => ChoicesPage | null | undefined) {
  const { t } = useT()
  const named = (keys: string[]) => keys.map(k => t(`bar.allergen.${k}`)).join(', ')
  function describeGroup(g: ChoiceGroup): string {
    const how = g.required ? t('bar.screens.choices.required') : t('bar.screens.choices.optional')
    const picks = g.maxPicks > 1 ? t('bar.screens.choices.up-to', { count: g.maxPicks }) : null
    const usual = g.options.find(o => o.key === g.defaultKey)?.label
    const pricing = g.source === 'mixers' && g.mixerPricing
      ? g.mixerPricing === 'fixed' ? t('bar.screens.choices.pricing-fixed', { amount: money(g.mixerFixedMinor ?? 0) }) : t(`bar.screens.choices.pricing.${g.mixerPricing}`)
      : null
    return [how, picks, usual ? t('bar.screens.choices.usual', { name: usual }) : null, pricing].filter(Boolean).join(' · ')
  }
  function allergenWords(a: ChoiceAllergens | undefined): string {
    if (!a) return t('bar.screens.product.allergens-unchecked')
    if (!a.contains.length && !a.mayContain.length) return t('bar.screens.product.none-listed')
    return [a.contains.length ? `${t('bar.screens.product.contains')}: ${named(a.contains)}` : null, a.mayContain.length ? `${t('bar.screens.product.may-contain')}: ${named(a.mayContain)}` : null].filter(Boolean).join(' · ')
  }
  function describeOption(o: ChoiceOption): string {
    const parts = [o.deltaMinor ? t('bar.screens.choices.adds', { amount: money(o.deltaMinor) }) : null, o.ageRestricted ? t('bar.screens.products.age-restricted') : null]
    const p = page()
    if (p?.canAllergens && o.optionId) {
      parts.push(allergenWords(p.allergens[o.optionId]))
      if (p.allergensFromStock.includes(o.optionId)) parts.push(t('bar.screens.choices.allergens-from-stock'))
    }
    return parts.filter(Boolean).join(' · ')
  }
  return { describeGroup, describeOption }
}

// The order of a hand-listed group's options, as the till offers them: by dragging a handle, its
// arrow keys, or the row's menu. The list moves at once and the saved order follows.
export function useBarChoiceOrder(group: () => ChoiceGroup, refresh: () => Promise<unknown>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const options = ref<ChoiceOption[]>([])
  watch(() => group().options, (now) => { options.value = now }, { immediate: true })
  async function saveOrder(keys: string[]) {
    try {
      await $api(`/api/bar/choices/${group().id}/order` as string, { method: 'POST', body: { optionIds: keys } })
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
    }
    await refresh()
  }
  function moveOption(from: number, to: number): Promise<void> {
    if (from < 0 || to < 0 || to >= options.value.length || from === to) return Promise.resolve()
    const next = [...options.value]
    next.splice(to, 0, next.splice(from, 1)[0]!)
    options.value = next
    return saveOrder(next.map(o => o.key))
  }
  function onReorder({ id, from, to }: { id: string, from: number, to: number }) {
    if (options.value[from]?.key === id) moveOption(from, to)
  }
  function onHandleKey(event: KeyboardEvent, o: ChoiceOption): Promise<void> | undefined {
    const by = handleKeyMove(event)
    if (!by) return
    event.preventDefault()
    const at = options.value.findIndex(x => x.key === o.key)
    return moveKeepingFocus(o.key, () => moveOption(at, at + by))
  }
  return { options, moveOption, onReorder, onHandleKey }
}
