// Passes at the till (BO-64): a pass found by the find box gives one entry tonight; one sold here gives
// its first entry tonight unless sold on its own; one whose money is owed may be paid for on its own.
import type { Ref } from 'vue'
import type { TillPass, TillPassBuy } from '../components/BoxOfficeTillPasses.vue'

export type TillRefusal = ReturnType<typeof toRefusal>

export function useTillPasses(performanceId: Ref<string | undefined>, refusal: Ref<TillRefusal | null>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const entries = ref<TillPass[]>([])
  const buys = ref<TillPassBuy[]>([])
  const collect = ref<TillPass[]>([])
  const found = ref<TillPass | null>(null)
  const hasPasses = computed(() => entries.value.length + buys.value.length + collect.value.length > 0)

  function drop() {
    entries.value = []
    buys.value = []
    collect.value = []
    found.value = null
  }
  /** The pass for what was typed or scanned, or null when no pass has that code. */
  async function look(text: string): Promise<TillPass | null> {
    if (!performanceId.value) return null
    try {
      return await $api<TillPass>('/api/box-office/desk/pass', { query: { performanceId: performanceId.value, code: text.trim() } })
    }
    catch (e) {
      const said = toRefusal(e)
      if (said?.code !== 'box-office.pass.unknown') refusal.value = said
      return null
    }
  }
  function foundPass(pass: TillPass) {
    found.value = pass
    if (!pass.unusable && !entries.value.some(p => p.code === pass.code)) entries.value = [...entries.value, pass]
  }
  const body = () => ({
    ...(entries.value.length ? { passes: entries.value.map(p => ({ code: p.code })) } : {}),
    ...(buys.value.length ? { buy: buys.value.map(b => ({ passTypeId: b.passTypeId, passPriceId: b.passPriceId, ...(b.entry ? {} : { entry: false }), ...(b.holder ? ('email' in b.holder ? { email: b.holder.email } : { accountId: b.holder.accountId }) : {}), ...(b.reference ? { reference: b.reference } : {}) })) } : {}),
    ...(collect.value.length ? { collect: collect.value.map(p => p.code) } : {}),
    ...(buys.value.some(b => b.cover?.length) ? { cover: buys.value.flatMap(b => b.cover ?? []) } : {}),
  })
  const receipt = (detail: string) => [
    ...entries.value.flatMap(p => [
      { key: `pass-entry ${p.code}`, label: t('box-office.screens.panel.pass.receipt-entry', { name: p.name }), detail: p.holder ?? detail, quantity: 1, amountMinor: 0 },
      ...(p.owedMinor > 0 ? [{ key: `pass-owed ${p.code}`, label: t('box-office.screens.panel.pass.receipt-owed', { name: p.name, price: p.priceName }), quantity: 1, amountMinor: p.owedMinor }] : []),
    ]),
    ...buys.value.flatMap((b, i) => [
      ...(b.entry ? [{ key: `pass-buy-entry ${i}`, label: t('box-office.screens.panel.pass.receipt-entry', { name: b.name }), detail, quantity: 1, amountMinor: 0 }] : []),
      { key: `pass-buy ${i}`, label: t('box-office.screens.panel.pass.receipt-buy', { name: b.name, price: b.priceName }), quantity: 1, amountMinor: b.amountMinor },
    ]),
    ...collect.value.map(p => ({ key: `pass-collect ${p.code}`, label: t('box-office.screens.panel.pass.receipt-owed', { name: p.name, price: p.priceName }), quantity: 1, amountMinor: p.owedMinor })),
  ].map(l => ({ ...l, more: undefined, fewer: undefined }))
  // A reservation on passes goes to their holder when nobody else is named.
  const holder = computed(() => [...new Set(entries.value.map(p => p.holder).filter(Boolean))].length === 1 ? entries.value.find(p => p.holder)!.holder : null)

  /** The passes in a sale picked up after a reload, found again by their codes; a pass sold, by its kind. */
  async function restore(value: { passes?: unknown, buy?: unknown, collect?: unknown, cover?: unknown }) {
    const codes = (list: unknown) => (Array.isArray(list) ? list.map(x => (typeof x === 'string' ? x : (x as { code?: unknown })?.code)).filter((c): c is string => typeof c === 'string') : [])
    const lookAll = async (list: unknown) => (await Promise.all(codes(list).map(c => look(c)))).filter((p): p is TillPass => !!p)
    entries.value = await lookAll(value.passes)
    collect.value = await lookAll(value.collect)
    if (!Array.isArray(value.buy) || !value.buy.length || !performanceId.value) return
    const onSale = (await $api<{ passes: { id: string, name: string, prices: { id: string, name: string, amountMinor: number }[] }[] }>('/api/box-office/desk/passes', { query: { performanceId: performanceId.value } })).passes
    buys.value = (value.buy as { passTypeId: string, passPriceId: string, entry?: boolean, accountId?: string, email?: string, reference?: string }[]).flatMap((b) => {
      const type = onSale.find(x => x.id === b.passTypeId)
      const price = type?.prices.find(p => p.id === b.passPriceId)
      if (!type || !price) return []
      const holder = b.email ? { email: b.email } : b.accountId ? { accountId: b.accountId, label: t('box-office.screens.panel.holder.restored') } : undefined
      return [{ passTypeId: type.id, passPriceId: price.id, name: type.name, priceName: price.name, amountMinor: price.amountMinor, entry: b.entry !== false, ...(holder ? { holder } : {}), ...(b.reference ? { reference: b.reference } : {}) }]
    })
    // The sale's tickets to cover ride with its first pass; the server matches them to the passes again.
    const cover = Array.isArray(value.cover) ? value.cover.filter((c): c is string => typeof c === 'string') : []
    if (cover.length && buys.value[0]) buys.value[0] = { ...buys.value[0], cover }
  }

  return { entries, buys, collect, found, hasPasses, holder, drop, look, foundPass, body, receipt, restore }
}
