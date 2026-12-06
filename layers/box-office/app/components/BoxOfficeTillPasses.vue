<!-- Passes in the till's box office panel (BO-64; mock-up approved by Matt, 18 November). A pass
     scanned or typed in the find box adds one entry for tonight, with what it still owes; one that
     cannot be used tonight says why, and what it owes can still be paid. A new pass is sold here
     (BoxOfficeTillPassSale) with its first entry tonight, or on its own, to the holder the seller
     picks. There is no pass tile: the find box is the way in. -->
<script setup lang="ts">
import type { Buyer } from './BoxOfficeBuyerPicker.vue'

export interface TillPass { passId?: string, code: string, name: string, priceName: string, holder: string | null, owedMinor: number, left: number | null, unusable: { code: string, reason: string, remedy: string | null } | null }
export interface TillPassBuy { passTypeId: string, passPriceId: string, name: string, priceName: string, amountMinor: number, entry: boolean, holder?: Buyer, /** Typed for a price only some people may have, in place of finding the holder. */ reference?: string, /** Tickets the holder already has, for this pass to cover once the sale is made (Matt, 19 November). */ cover?: string[] }
/** A booking's buyer to sell a pass to on its own, whose tickets it then covers (Matt, 19 November). */
export interface TillUpgrade { holder?: Buyer }
export interface TillOnSale { id: string, name: string, covers: boolean, holder: 'auto' | 'named' | 'open', uses: number | null, ahead: number, prices: { id: string, name: string, amountMinor: number, proofNote: string | null, restricted: boolean, insteadOf: string[], reference?: { label: string, field?: string, shape: string } }[] }
interface SaleTicket { ticketTypeId: string, name: string, amountMinor: number, quantity: number }

const props = defineProps<{ performanceId: string, locked: boolean, /** The sale's tickets by kind, for the offer to swap one for a pass. */ tickets?: SaleTicket[] }>()
/** A ticket of this kind is to come out of the sale: it became a pass's first entry. */
const emit = defineEmits<{ swap: [ticketTypeId: string] }>()
const entries = defineModel<TillPass[]>('entries', { required: true })
const buys = defineModel<TillPassBuy[]>('buys', { required: true })
const collect = defineModel<TillPass[]>('collect', { required: true })
/** The pass just found, until the next search. */
const found = defineModel<TillPass | null>('found', { required: true })
/** Set by the panel to open the sale of a pass as an upgrade; taken back to null once opened. */
const upgrade = defineModel<TillUpgrade | null>('upgrade', { default: null })

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()

const has = (list: TillPass[], p: TillPass) => list.some(x => x.code === p.code)
const holderOf = (p: TillPass) => p.holder ?? t('box-office.screens.panel.pass.no-holder')
const foundAdded = computed(() => !!found.value && has(entries.value, found.value))
const foundCollecting = computed(() => !!found.value && has(collect.value, found.value))
const foundWords = computed(() => {
  const p = found.value
  if (!p) return ''
  if (p.unusable) return [p.unusable.reason, p.unusable.remedy].filter(Boolean).join(' ')
  const added = foundAdded.value ? t('box-office.screens.panel.pass.added') : t('box-office.screens.panel.pass.removed')
  return p.owedMinor > 0 && foundAdded.value ? `${added} ${t('box-office.screens.panel.pass.owes', { amount: money(p.owedMinor) })}` : added
})
const foundActions = computed(() => {
  const p = found.value
  if (!p || props.locked) return []
  const out: { label: string, color: 'neutral', variant: 'outline' | 'link', onClick: () => void }[] = []
  if (!p.unusable) {
    out.push(foundAdded.value
      ? { label: t('box-office.screens.panel.pass.undo'), color: 'neutral', variant: 'outline', onClick: () => { entries.value = entries.value.filter(x => x.code !== p.code) } }
      : { label: t('box-office.screens.panel.pass.add-again'), color: 'neutral', variant: 'outline', onClick: () => { entries.value = [...entries.value, p] } })
  }
  else if (p.owedMinor > 0 && !foundCollecting.value) {
    out.push({ label: t('box-office.screens.panel.pass.collect', { amount: money(p.owedMinor) }), color: 'neutral', variant: 'outline', onClick: () => { collect.value = [...collect.value, p] } })
  }
  out.push({ label: t('box-office.screens.panel.pass.dismiss'), color: 'neutral', variant: 'link', onClick: () => { found.value = null } })
  return out
})

// Selling a new pass: what is on sale is read once a performance, and the sale opens with a pass
// already picked for a swap, or its holder for an upgrade.
const selling = ref(false)
const onSale = ref<TillOnSale[]>([])
const saleRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const upgrading = ref(false)
const initial = ref<string | undefined>()
const initialHolder = ref<Buyer | undefined>()
// Each opening is a fresh form, even when an upgrade replaces one already open.
const opened = ref(0)
let loadedFor = ''
async function loadOnSale() {
  if (loadedFor === props.performanceId) return
  onSale.value = (await $api<{ passes: TillOnSale[] }>('/api/box-office/desk/passes', { query: { performanceId: props.performanceId } })).passes
  loadedFor = props.performanceId
}
watch(upgrade, (u) => {
  if (!u) return
  upgrade.value = null
  closeSelling()
  upgrading.value = true
  initialHolder.value = u.holder
  void openSelling()
}, { immediate: true })
async function openSelling(prefill?: { value: string, swapping: string }) {
  selling.value = true
  opened.value++
  saleRefusal.value = null
  swapping.value = prefill?.swapping ?? null
  initial.value = prefill?.value
  try {
    await loadOnSale()
  }
  catch (e) {
    saleRefusal.value = toRefusal(e)
  }
}

// The offer to swap a ticket in the sale for a pass (mock-up approved by Matt, 18 November): one
// button for each kind of ticket a price is offered instead of, while the pass is cheaper a show and
// covers more shows still to come. Not now hides it for the rest of this sale.
const swapping = ref<string | null>(null)
const notNow = ref(false)
watch(() => props.performanceId, () => {
  notNow.value = false
})
watch(() => (props.tickets ?? []).length, (n) => {
  if (!n) notNow.value = false
  else loadOnSale().catch(() => {})
}, { immediate: true })
const swaps = computed(() => (props.tickets ?? []).flatMap(ticket => onSale.value.filter(type => type.covers && type.ahead >= 3).flatMap(type => type.prices.flatMap((price) => {
  const entries = Math.min(type.ahead, type.uses ?? type.ahead)
  if (!price.insteadOf.includes(ticket.ticketTypeId) || price.amountMinor >= ticket.amountMinor * entries) return []
  return [{ ticket, type, price, more: price.amountMinor - ticket.amountMinor }]
}))))
const swapNames = computed(() => [...new Set(swaps.value.map(s => s.type.name))])
const swapActions = computed(() => [
  ...swaps.value.map(s => ({
    label: t('box-office.screens.panel.pass.swap', { ticket: s.ticket.name, pass: s.type.name, price: s.price.name, amount: money(s.more) }),
    color: 'neutral' as const,
    variant: 'outline' as const,
    onClick: () => openSelling({ value: `${s.type.id} ${s.price.id}`, swapping: s.ticket.ticketTypeId }),
  })),
  { label: t('box-office.screens.panel.pass.not-now'), color: 'neutral' as const, variant: 'link' as const, onClick: () => { notNow.value = true } },
])
function addSale(buy: TillPassBuy) {
  buys.value = [...buys.value, buy]
  // A swap: the ticket it replaces comes out of the sale, as its entry is the pass's.
  if (swapping.value && buy.entry) emit('swap', swapping.value)
  closeSelling()
}
function closeSelling() {
  selling.value = false
  upgrading.value = false
  swapping.value = null
  initial.value = undefined
  initialHolder.value = undefined
}
</script>

<template>
  <div class="space-y-3">
    <UAlert
      v-if="found"
      :color="found.unusable ? 'warning' : 'success'"
      variant="subtle"
      icon="i-lucide-id-card"
      :title="t('box-office.screens.panel.pass.title', { name: found.name, holder: holderOf(found) })"
      :description="foundWords"
      :actions="foundActions"
    />
    <BoxOfficePassCoverPanel
      v-if="found?.passId && !locked"
      :pass-id="found.passId"
      mode="staff"
      :holder="found.holder"
    />
    <UAlert
      v-if="swaps.length && !notNow && !selling && !locked"
      color="info"
      variant="subtle"
      icon="i-lucide-id-card"
      :title="swapNames.length === 1 ? t('box-office.screens.panel.pass.swap-title', { name: swapNames[0]! }) : t('box-office.screens.panel.pass.swap-title-several')"
      :description="t('box-office.screens.panel.pass.swap-help')"
      :actions="swapActions"
    />
    <BoxOfficeTillPassesInSale
      v-model:entries="entries"
      v-model:buys="buys"
      v-model:collect="collect"
      :locked="locked"
    />
    <UButton
      v-if="!selling"
      icon="i-lucide-id-card"
      color="neutral"
      variant="outline"
      class="w-full justify-center sm:w-auto"
      :label="t('box-office.screens.panel.pass.sell')"
      :disabled="locked"
      @click="openSelling()"
    />
    <BoxOfficeTillPassSale
      v-else
      :key="opened"
      :performance-id="performanceId"
      :locked="locked"
      :on-sale="onSale"
      :refusal="saleRefusal"
      :upgrading="upgrading"
      :initial="initial"
      :initial-holder="initialHolder"
      :money="money"
      @add="addSale"
      @close="closeSelling"
    />
  </div>
</template>
