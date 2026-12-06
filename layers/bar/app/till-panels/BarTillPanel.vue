<!-- The bar's panel in the till (S2, and the till proposal of 17 November 2026): the outlet's products
     at its prices as tiles, a category at a time or all together. A product sold one way is added
     with one press; one with several sizes opens a window to pick the size. What is added goes on
     the till's receipt (the `receipt` event), where its steppers are, so the panel keeps no basket
     of its own on screen. The till adds the bar's lines to anything else being paid for and takes
     one payment; the bar sale is written only when payment starts. With `large` (the combined till
     in live mode) the tiles are bigger, for a phone or tablet.

     The first product that needs an age check asks "Does the customer look under 25?" once for the
     sale, and the answer stays on the receipt, where it can be changed. Refusing is one more press:
     the theatre's reasons are buttons, and the one pressed records the refusal. Before pressing,
     the seller says whether only the age-restricted lines are refused (the rest of the sale carries
     on, and the register ties the refusal to it) or the whole sale. A refusal can also be recorded
     with nothing in the sale. -->
<script setup lang="ts">
import type { TileFacts } from '../components/BarTillTile.vue'
import type { Refused, Said } from '../composables/useBarTillBasket'
import type { Menu, Tile } from '../composables/useBarTillCatalogue'
import type { Receipt } from '../composables/useBarTillSale'

interface Outlet { id: string, name: string, kind: string }
type Terms = { terms: { id: string, label: string }[] }

const props = defineProps<{ modelValue: unknown, locked: boolean, summary: { lines: { label: string, amountMinor: number }[], amountMinor: number } | null, large?: boolean, settled?: string | null }>()
const emit = defineEmits<{
  'update:modelValue': [unknown]
  'receipt': [Receipt]
}>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const { time } = useDates()

const DEVICE_OUTLET = 'bar.till.outlet'
const { data: places } = await useAPI<{ outlets: Outlet[] }>('/api/bar/till/outlets', { key: 'bar:till-outlets' })
const { data: discountReasons } = await useAPI<Terms>('/api/core/vocabularies/bar.discount-reason/terms', { key: 'bar:discount-reasons', default: () => ({ terms: [] }) })
const { data: reasons } = await useAPI<Terms>('/api/core/vocabularies/bar.refusal-reason/terms', { key: 'bar:refusal-reasons', default: () => ({ terms: [] }) })
const reasonItems = computed(() => (reasons.value?.terms ?? []).map(r => ({ value: r.id, label: r.label })))
const outletId = ref<string | undefined>(undefined)
onMounted(() => {
  let kept: string | null = null
  try {
    kept = localStorage.getItem(DEVICE_OUTLET)
  }
  catch {
    // Storage blocked: the first outlet is chosen.
  }
  const list = places.value?.outlets ?? []
  outletId.value = list.find(o => o.id === kept)?.id ?? list[0]?.id
})
const outletItems = computed(() => (places.value?.outlets ?? []).map(o => ({ value: o.id, label: o.name })))

const menu = ref<Menu | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const refused = ref<Refused | null>(null)
const catalogue = useBarTillCatalogue(menu)
const view = useBarTillView(menu, catalogue)
const { query, searching, category, path, layout, current, folder, subFolder, sections, folders, q } = view
const { label, groupsOf, unitOf, tops, favourites } = catalogue
const { hasAllergens, allergensOpen, avoid, allergenSections, mark, warns, fits } = useBarTillAllergens(catalogue, view, refused)
const sale = useBarTillSale({
  menu, catalogue, avoid, refused, money,
  locked: () => props.locked,
  reasonOf: id => discountReasons.value.terms.find(r => r.id === id)?.label ?? '',
  tell: { value: v => emit('update:modelValue', v), receipt: r => emit('receipt', r) },
})
const { lines, total, settling, receiptTo, sentBasket, ageUnanswered, restricted, prompt, idTypes } = sale
const { refusing, problem: refusalProblem, saving, restrictedNames, scoped, refuseFromPrompt, refuseFromPanel, backToPrompt, refuse } = useBarTillRefusal({ menu, sale, refused, reasons: reasonItems, label })
const mayDiscount = computed(() => !!menu.value?.discount?.allowed && menu.value.discount.maxPercent > 0)

watch(outletId, async (id) => {
  if (!id) return
  try {
    localStorage.setItem(DEVICE_OUTLET, id)
  }
  catch {
    // Storage blocked: the outlet is asked for again next time.
  }
  refusal.value = null
  try {
    menu.value = await $api<Menu>('/api/bar/till/menu', { query: { outlet: id } })
  }
  catch (e) {
    menu.value = null
    refusal.value = toRefusal(e)
  }
  // A sale already here from a linked device is taken up, not cleared away.
  const given = props.modelValue as Said | null | undefined
  if (menu.value && given && sale.told(given) && given.outletId === menu.value.outletId) {
    sale.keeper.skip()
    sale.adopt(given)
  }
  else if (sale.keeper.restore()) sale.send()
  else sale.clear()
})
// The till empties every panel after a payment or when the sale is cleared: start a new basket,
// with a new key. A paid sale (the till was locked while it was taken) ends the customer, and with
// them any refusal; clearing the sale by hand does not.
watch(() => [props.modelValue, props.locked] as const, ([value], [, wasLocked]) => {
  if (value !== null && value !== undefined) {
    if (sale.told(value)) sale.adopt(value as Said)
    return
  }
  if (value === undefined) return
  // The till emptied the panel: a tab that was being settled is no longer in the sale.
  settling.value = null
  if (wasLocked) refused.value = null
  if (sale.basket.value.size) {
    sale.clientKey.value = crypto.randomUUID()
    sale.clear()
  }
})
// What the customer avoids and any refusal are kept with the basket, for a reload.
watch([avoid, refused], sale.keeper.keep, { deep: true })

// Completed with nothing to pay (BAR-20): that customer is served, as after a payment.
const { completing, problem: freeProblem, complete } = useBarFreeSale(sale.newCustomer)
const costsNothing = computed(() => !settling.value && lines.value.length > 0 && total.value === 0)

// A product with several sizes opens the size window; one with choices opens the choice window.
const sizing = ref<Tile | null>(null)
const choosing = ref<Tile | null>(null)
function press(tile: Tile) {
  if (tile.choices) choosing.value = tile
  else if (tile.items.length === 1) sale.add(tile.items[0]!)
  else sizing.value = tile
}
const inSale = (tile: Tile) => lines.value.reduce((n, l) => n + (l.item.productId === tile.productId ? l.quantity : 0), 0)
// Low or Out as a word (BAR-38): out when no size can be made from the stock here, low when any is short.
// Stock never stops a sale, so the tile stays pressable.
function stockOf(tile: Tile): 'low' | 'out' | null {
  const states = tile.items.map(i => menu.value?.stock?.[i.variantId])
  if (states.every(s => s === 'out')) return 'out'
  return states.some(Boolean) ? 'low' : null
}
/** A product that is age-restricted in every size cannot be added while a refusal stands. */
const barred = (tile: Tile) => !!refused.value && tile.items.every(i => i.ageRestricted)
const factsOf = (tile: Tile): TileFacts => ({ price: money(tile.fromMinor), inSale: inSale(tile), mark: mark(tile), stock: stockOf(tile), barred: barred(tile) })
const asking = computed({ get: () => !!prompt.value, set: (open) => { if (!open) prompt.value = null } })
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <RefusalNotice :refusal="freeProblem" />
    <p
      v-if="places && !places.outlets.length"
      class="text-sm text-muted"
    >
      {{ t('bar.desk.no-outlet') }}
    </p>
    <BarTillToolbar
      v-else
      v-model:outlet-id="outletId"
      v-model:query="query"
      v-model:searching="searching"
      :outlets="outletItems"
      :menu="menu"
      :searchable="tops.length > 0"
      :has-allergens="hasAllergens"
      :avoiding="avoid.length"
      :has-lines="lines.length > 0"
      :locked="locked"
      @allergens="allergensOpen = true"
      @refuse="refuseFromPanel()"
    >
      <BarTillDiscount
        v-if="menu && mayDiscount"
        :lines="lines.map(l => ({ key: l.key, label: label(l.item), lineMinor: l.unitMinor * l.quantity, discount: l.discount }))"
        :max-percent="menu.discount!.maxPercent"
        :reasons="discountReasons.terms"
        :locked="locked || !!settling"
        @apply="sale.applyDiscount"
      />
      <BarTillPark
        v-if="menu"
        :outlet-id="menu.outletId"
        :basket="settling ? null : sentBasket"
        :locked="locked || !!settling"
        @parked="sale.newSale"
        @recall="sale.adopt"
      />
      <BarTabCharge
        v-if="menu"
        :outlet-id="menu.outletId"
        :basket="sentBasket"
        :total-minor="total"
        :locked="locked"
        :needs-age="ageUnanswered"
        :large="large"
        @charged="sale.newCustomer"
        @ask-age="sale.ask(null, 0)"
        @settle="sale.settleTab"
      />
    </BarTillToolbar>
    <UAlert
      v-if="menu?.priceListAllowed === false"
      color="warning"
      variant="subtle"
      icon="i-lucide-lock"
      :title="t('bar.desk.price-list-not-yours', { name: menu.priceList })"
      :description="t('bar.desk.price-list-not-yours-help')"
    />
    <UAlert
      v-if="menu?.sellerUnderEighteen && restricted"
      color="info"
      variant="subtle"
      icon="i-lucide-user-check"
      :title="t('bar.desk.under-18-seller')"
      :description="t('bar.desk.under-18-seller-help')"
    />

    <UAlert
      v-if="refused"
      color="error"
      variant="subtle"
      icon="i-lucide-ban"
      :title="refused.reason ? t('bar.desk.refused.title', { time: time(refused.at), reason: refused.reason }) : t('bar.desk.refused.title-plain', { time: time(refused.at) })"
      :description="t('bar.desk.refused.help')"
      :actions="[{ label: t('bar.desk.refused.new-customer'), color: 'neutral', variant: 'outline', icon: 'i-lucide-user-round-plus', onClick: sale.newCustomer }]"
      role="status"
    />

    <UAlert
      v-if="costsNothing && sentBasket"
      color="neutral"
      variant="subtle"
      icon="i-lucide-circle-check"
      :title="t('bar.desk.free.title')"
      :description="ageUnanswered ? t('bar.desk.free.age-first') : t('bar.desk.free.help')"
      :actions="[{ label: t('bar.desk.free.complete'), color: 'neutral', variant: 'outline', icon: 'i-lucide-check', loading: completing, disabled: locked || ageUnanswered, onClick: () => { void complete(sentBasket!) } }]"
    />
    <BarSellerNotice
      v-if="menu?.seller"
      :verdict="menu.seller"
    />
    <BarTabReceiptEmail
      v-if="settling?.kind === 'floating'"
      v-model="receiptTo"
    />
    <BarTillTiles
      v-if="menu"
      v-model:category="category"
      v-model:path="path"
      :layout="layout"
      :tops="tops"
      :favourites="favourites"
      :current="current"
      :folder="folder"
      :sub-folder="subFolder"
      :sections="sections"
      :folders="folders"
      :searched="!!q"
      :locked="locked"
      :large="large"
      :age-check="menu.ageCheck"
      :facts-of="factsOf"
      @press="press"
    />

    <BarTillAllergens
      v-model:open="allergensOpen"
      v-model:avoid="avoid"
      :sections="allergenSections"
      :statement="menu?.allergenStatement"
    />
    <BarTillSizes
      v-model:tile="sizing"
      @pick="sale.add"
    />
    <BarTillChoices
      v-model:tile="choosing"
      :groups-of="groupsOf"
      :unit-of="unitOf"
      :fits="fits"
      :warns="warns"
      :refused="!!refused"
      :age-check="menu?.ageCheck"
      @add="sale.add"
    />
    <BarTillAgeQuestion
      v-model:open="asking"
      :challenge-age="menu?.ageCheck.challengeAge ?? 25"
      :minimum-age="menu?.ageCheck.minimumAge"
      :id-types="idTypes"
      :for-name="prompt?.entry ? label(prompt.entry.item) : null"
      @answer="sale.answerPrompt"
      @refuse="refuseFromPrompt()"
    />
    <BarTillRefusal
      v-model:refusing="refusing"
      :has-lines="lines.length > 0"
      :scoped="scoped"
      :restricted-names="restrictedNames"
      :describes="!!menu?.ageCheck.description"
      :reasons="reasonItems"
      :saving="saving"
      :problem="refusalProblem"
      @refuse="refuse"
      @back="backToPrompt()"
    />
  </div>
</template>
