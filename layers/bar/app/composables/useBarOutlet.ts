// An outlet (S13) as its page and the outlets list read it: the form's values, the body the routes
// take, the choices each field offers, the line that describes it, and saving it.

export type BarOutletKind = 'bar' | 'kiosk' | 'desk'
export type BarTillLayout = 'chips' | 'folders' | 'rail'
export interface BarOutlet { id: string, name: string, kind: BarOutletKind, priceListId: string, priceList: string, spaceId: string | null, stockLocationId: string | null, tillLayout: BarTillLayout, favourites: string[], active: boolean, selfService: boolean, sellRequirement: string | null }
interface Option { id: string, name: string }
export interface BarOutletSize { id: string, product: string, size: string, category: string, pricedOn: string[] }
export interface BarOutlets { outlets: BarOutlet[], lists: Option[], spaces: Option[], locations: Option[], sizes: BarOutletSize[], requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }
export interface BarOutletForm { name: string, kind: BarOutletKind, priceListId: string, spaceId: string, stockLocationId: string, tillLayout: BarTillLayout, favourites: string[], selfService: boolean, sellRequirement: string }

const NONE = 'none'
const KINDS = ['bar', 'kiosk', 'desk'] as const
const LAYOUTS = ['chips', 'folders', 'rail'] as const
const orNone = (id: string | null) => id ?? NONE
const orNull = (value: string) => value === NONE ? null : value

/** The form an outlet opens with; a new one starts on the first list, and the only stock location when there is one. */
export function barOutletForm(o: BarOutlet | undefined, page: Pick<BarOutlets, 'lists' | 'locations'> | null): BarOutletForm {
  if (o) return { name: o.name, kind: o.kind, priceListId: o.priceListId, spaceId: orNone(o.spaceId), stockLocationId: orNone(o.stockLocationId), tillLayout: o.tillLayout, favourites: [...o.favourites], selfService: o.selfService, sellRequirement: orNone(o.sellRequirement) }
  const locations = page?.locations ?? []
  return { name: '', kind: 'bar', priceListId: page?.lists[0]?.id ?? '', spaceId: NONE, stockLocationId: locations.length === 1 ? locations[0]!.id : NONE, tillLayout: 'chips', favourites: [], selfService: false, sellRequirement: NONE }
}

/** What creating and changing an outlet take: none as null, and a desk never serves itself. */
export const barOutletBody = (f: BarOutletForm) => ({
  name: f.name, kind: f.kind, priceListId: f.priceListId || null, spaceId: orNull(f.spaceId), stockLocationId: orNull(f.stockLocationId),
  tillLayout: f.tillLayout, selfService: f.kind !== 'desk' && f.selfService, sellRequirement: orNull(f.sellRequirement),
})

export function useBarOutletChoices(page: () => BarOutlets | null, form: () => BarOutletForm | null) {
  const { t } = useT()
  const kindItems = computed(() => KINDS.map(k => ({ value: k, label: t(`bar.screens.outlets.kinds.${k}`) })))
  const listItems = computed(() => (page()?.lists ?? []).map(l => ({ value: l.id, label: l.name })))
  const spaceItems = computed(() => [{ value: NONE, label: page()?.spaces.length ? t('bar.screens.outlets.no-space') : t('bar.screens.outlets.no-spaces') }, ...(page()?.spaces ?? []).map(s => ({ value: s.id, label: s.name }))])
  const locationItems = computed(() => [{ value: NONE, label: t('bar.screens.outlets.no-stock') }, ...(page()?.locations ?? []).map(l => ({ value: l.id, label: l.name }))])
  const layoutItems = computed(() => LAYOUTS.map(l => ({ value: l, label: t(`bar.screens.outlets.layouts.${l}`) })))
  // Only a size priced on the outlet's list can be pinned: one with no price is not on its till. "Each" is never shown.
  const sizeItems = computed(() => (page()?.sizes ?? [])
    .filter(s => s.pricedOn.includes(form()?.priceListId ?? '') || form()?.favourites.includes(s.id))
    .map(s => ({ value: s.id, label: s.size === 'Each' ? s.product : `${s.product} · ${s.size}`, description: s.category })))
  return { kindItems, listItems, spaceItems, locationItems, layoutItems, sizeItems }
}

export function useBarOutletWords(page: () => BarOutlets | null) {
  const { t, te } = useT()
  const requirementLabel = (ref: string) => {
    const label = page()?.requirementChoices.labels[ref] ?? ref
    return te(label) ? t(label) : label
  }
  const spaceName = (id: string | null) => id ? page()?.spaces.find(s => s.id === id)?.name ?? null : null
  const describe = (o: BarOutlet) => [
    t(`bar.screens.outlets.kinds.${o.kind}`),
    t('bar.screens.outlets.sells-from', { list: o.priceList }),
    spaceName(o.spaceId),
    t(`bar.screens.outlets.layouts.${o.tillLayout}`),
    o.favourites.length ? t('bar.screens.outlets.favourite-count', { count: o.favourites.length }) : null,
    o.selfService ? t('bar.screens.outlets.self-service-on') : null,
    o.sellRequirement ? t('bar.screens.outlets.requires', { what: requirementLabel(o.sellRequirement) }) : null,
  ].filter(Boolean).join(' · ')
  return { describe }
}

/** The outlet page's form: `new` makes one. `save` answers the outlet's id and throws a refusal for the form to show. */
export function useBarOutletEditor(outletId: () => string, page: () => BarOutlets | null, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const isNew = computed(() => outletId() === 'new')
  const outlet = computed(() => page()?.outlets.find(o => o.id === outletId()))
  const form = ref<BarOutletForm>(barOutletForm(undefined, null))
  const saved = ref('')
  const dirty = computed(() => JSON.stringify(form.value) !== saved.value)
  function reset() {
    form.value = barOutletForm(outlet.value, page())
    saved.value = JSON.stringify(form.value)
  }
  async function save(): Promise<string> {
    const body = barOutletBody(form.value)
    const id = isNew.value
      ? (await $api<{ outletId: string }>('/api/bar/outlets', { method: 'POST', body })).outletId
      : outletId()
    if (!isNew.value) await $api(`/api/bar/outlets/${id}` as string, { method: 'PATCH', body })
    if (form.value.favourites.join() !== (outlet.value?.favourites ?? []).join()) await $api(`/api/bar/outlets/${id}/favourites` as string, { method: 'POST', body: { variantIds: form.value.favourites } })
    saved.value = JSON.stringify(form.value)
    toast.add({ title: isNew.value ? t('bar.screens.outlets.created', { name: form.value.name }) : t('bar.screens.outlets.saved'), color: 'success' })
    await refresh()
    return id
  }
  return { isNew, outlet, form, dirty, reset, save }
}
