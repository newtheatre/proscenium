<!-- Choose tickets (Box office specification, part 6; BO-10, BO-11), on its own page and in the
     booking drawer: one performance's ticket types and prices in each part of the house, with steppers. The button says what it will do and what it
     costs; pressing it holds the seats, which is when the countdown starts, and goes on to Check and
     pay. A companion ticket needs a paid ticket with it. No count of seats is ever shown. A member
     price the visitor is not signed in for can take a reference instead, such as a student ID: one
     box for each ticket, worded by Membership, shown only on that ticket type. A signed-in member's
     own membership covers their own ticket, and each further one takes the friend's (V14). Above, when latecomers
     are let in, so nobody finds out on the night. In the drawer (`drawer`), holding goes on to Check
     and pay there instead of to its page. -->
<script setup lang="ts">
import { CHOOSE_TICKETS, chooseKey, useChooseTickets, type ChoosePage } from '../composables/useChooseTickets'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { money } = await useMoney()
const route = useRoute()
const props = defineProps<{ performanceId: string, drawer?: boolean, changing?: boolean }>()
const emit = defineEmits<{ held: [] }>()
const performanceId = computed(() => props.performanceId)

const { data, refresh } = await useAPI<ChoosePage>(() => `/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}`, { key: `box-office:book:${performanceId.value}` })
// This performance's own booking page: where signing in comes back to, and where Change tickets returns.
const here = computed(() => (data.value ? `/book/${data.value.production.slug}/${data.value.performance.id}` : route.path))
const { viewer } = useViewer()

const choose = useChooseTickets({ performanceId, data, here, refresh: () => refresh(), money })
provide(CHOOSE_TICKETS, choose)
const { counts, refusal, referenceRefusal, passRefusal, chosen, quantity, totalMinor, currency, extrasOpen, companionAlone, tooMany, atLimit, referencesMissing, seatsNote, takesReferences, firstTyped, referencesOf, promoInput, promo, tryCode, passes, buying, swaps, covered, coverCredit, swappable, holdsOwn, kinds, setSwapCount, buys, passMinor, swapReferencesMissing, sentForCheck, resumeAsk } = choose

const allSoldOut = computed(() => !!data.value?.bands.length && data.value.bands.every(b => b.soldOut))
// BO-06: a sold-out house offers its waiting list while that takes places.
const waitingOpen = ref(false)
watch(allSoldOut, async (out) => {
  if (!out || !import.meta.client) return
  waitingOpen.value = (await $api<{ open: boolean }>(`/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}/waiting-list`).catch(() => ({ open: false }))).open
}, { immediate: true })
const siteKey = useRuntimeConfig().public.turnstile?.siteKey
const challenge = ref('')
const turnstile = useTemplateRef<{ reset: () => void }>('turnstile')
// The button is always there to press and says what is missing; only the bot check, which no field can fix, holds it back.
const checking = computed(() => !!siteKey && !challenge.value)
const ready = computed(() => quantity.value > 0 && !companionAlone.value && !tooMany.value && !referencesMissing.value && !swapReferencesMissing.value && !checking.value)
const pressed = ref(false)
const busy = ref(false)
const holdLabel = computed(() => {
  if (!quantity.value) return t('box-office.book.continue')
  if (buying.value.length || swaps.value.length) return t('box-office.book.hold-with-pass', { count: quantity.value, total: money(totalMinor.value + passMinor.value, currency.value) })
  return totalMinor.value === 0 ? t('box-office.book.hold-free', { count: quantity.value }) : t('box-office.book.hold', { count: quantity.value, total: money(totalMinor.value, currency.value) })
})

// Tickets already held in this tab for this performance: a banner with the time left, and with
// Change tickets (?change=1) the choices filled in again.
const held = ref<{ expiresAt: number } | null>(null)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  if (await resumeAsk()) return
  const remembered = recallBasket()
  if (!remembered || remembered.back.split('?')[0] !== here.value) return
  const basket = await $api<{ state: string, expiresAt: number | null }>(`/api/box-office/baskets/${encodeURIComponent(remembered.orderId)}`, { headers: { 'x-basket-token': remembered.token } }).catch(() => null)
  if (basket?.state !== 'basket' || !basket.expiresAt || basket.expiresAt <= Date.now()) return
  held.value = { expiresAt: basket.expiresAt }
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
  if ((props.changing || route.query.change) && remembered.choices) await refill(remembered)
})
/** Change tickets: the choices held are filled in again, passes and code included. */
async function refill(remembered: NonNullable<ReturnType<typeof recallBasket>>) {
  counts.value = Object.fromEntries((remembered.choices ?? []).map(c => [chooseKey(c.bandId, c.ticketTypeId), c.quantity]))
  if (remembered.passes?.length || remembered.promoCode) extrasOpen.value = true
  if (remembered.passes) passes.value = remembered.passes
  if (remembered.buying) buying.value = remembered.buying
  if (remembered.swaps) swaps.value = remembered.swaps
  if (remembered.promoCode) {
    promoInput.value = remembered.promoCode
    await tryCode()
  }
}
onBeforeUnmount(() => clearInterval(timer))
const heldLeft = computed(() => held.value ? Math.max(0, Math.floor((held.value.expiresAt - now.value) / 1000)) : 0)
const heldClock = computed(() => `${Math.floor(heldLeft.value / 60)}:${String(heldLeft.value % 60).padStart(2, '0')}`)

// Changing tickets: the basket held next takes the old one's place and its time, and the server lets it go (BO-11).
function changingFrom(before: ReturnType<typeof recallBasket>): { orderId: string, token: string } | null {
  return (props.changing || route.query.change) && before ? { orderId: before.orderId, token: before.token } : null
}
// Another basket left from earlier is let go once new tickets are held.
function letGoEarlier(before: ReturnType<typeof recallBasket>, held: string) {
  if (before && before.orderId !== held)
    void $api(`/api/box-office/baskets/${encodeURIComponent(before.orderId)}/release`, { method: 'POST', body: {}, headers: { 'x-basket-token': before.token } }).catch(() => undefined)
}
// What the hold asks for: the tickets left, with their references, and the passes added, bought and swapped for.
function holdBody(replaces: { orderId: string, token: string } | null) {
  return {
    performanceId: performanceId.value,
    lines: chosen.value.map(c => ({ bandId: c.band.bandId, ticketTypeId: c.type.ticketTypeId, quantity: c.quantity, ...(takesReferences(c.type) && c.quantity > firstTyped(c.type) ? { references: referencesOf(c.band.bandId, c.type.ticketTypeId, c.quantity) } : {}) })),
    promoCode: promo.value?.code,
    ...(passes.value.length ? { passes: passes.value.map(p => ({ code: p.code, ...(p.wheelchair ? { wheelchair: true } : {}) })) } : {}),
    ...(buying.value.length || buys.value.length ? { buy: [...buying.value.map(b => ({ passTypeId: b.passTypeId, passPriceId: b.passPriceId, ...(b.wheelchair ? { wheelchair: true } : {}) })), ...buys.value] } : {}),
    ...(covered.value.length && buys.value.length ? { cover: covered.value } : {}),
    ...(replaces ? { replaces } : {}),
  }
}

async function hold() {
  pressed.value = true
  if (!ready.value) return
  refusal.value = null
  busy.value = true
  const before = recallBasket()
  const replaces = changingFrom(before)
  try {
    const basket = await $api<{ orderId: string, token: string, expiresAt: number }>('/api/box-office/baskets', {
      method: 'POST',
      body: holdBody(replaces),
      headers: challenge.value ? { 'cf-turnstile-response': challenge.value } : {},
    })
    if (!replaces) letGoEarlier(before, basket.orderId)
    rememberBasket({ orderId: basket.orderId, token: basket.token, back: here.value, choices: chosen.value.map(c => ({ bandId: c.band.bandId, ticketTypeId: c.type.ticketTypeId, quantity: c.quantity })), promoCode: promo.value?.code, passes: passes.value, buying: buying.value, swaps: swaps.value })
    if (props.drawer) emit('held')
    else await navigateTo('/book/basket')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    // The token was used up by the refused hold: run the check again for a new one.
    turnstile.value?.reset()
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    v-if="data"
    class="space-y-6"
  >
    <p
      v-if="data.production.ageMin !== null"
      class="flex items-center gap-2"
      :class="data.production.ageRestricted ? 'font-medium' : 'text-sm text-muted'"
    >
      <UIcon
        :name="data.production.ageRestricted ? 'i-lucide-id-card' : 'i-lucide-info'"
        class="shrink-0"
      />
      {{ data.production.ageRestricted ? t('box-office.book.age.restricted', { age: data.production.ageMin }) : t('box-office.book.age.recommended', { age: data.production.ageMin }) }}
    </p>
    <LatecomersNote
      v-if="data.performance.latecomers"
      :rule="data.performance.latecomers"
      rules
    />
    <UAlert
      v-if="heldLeft > 0"
      color="info"
      variant="subtle"
      icon="i-lucide-timer"
      :title="t('box-office.book.held.title', { time: heldClock })"
      :actions="[{ label: t('box-office.book.held.go'), ...(drawer ? { onClick: () => emit('held') } : { to: '/book/basket' }), color: 'neutral', variant: 'outline' }]"
    />
    <UAlert
      v-if="data.state !== 'on_sale'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      :title="t(`box-office.book.state.${data.state}`, { when: data.onSaleAt ? dateTime(data.onSaleAt) : '' })"
    />
    <template v-else-if="allSoldOut">
      <UAlert
        color="neutral"
        variant="subtle"
        icon="i-lucide-ticket-x"
        :title="t('box-office.book.all-sold-out')"
        :description="t('box-office.book.all-sold-out-remedy')"
      />
      <UButton
        v-if="waitingOpen"
        :to="`${here}/waiting-list`"
        :label="t('box-office.book.join-waiting-list')"
      />
      <UButton
        :to="`/whats-on/${data.production.slug}`"
        color="neutral"
        variant="outline"
        :label="t('box-office.book.other-dates')"
      />
    </template>
    <template v-else>
      <RefusalNotice :refusal="referenceRefusal || passRefusal ? null : refusal" />
      <UButton
        v-if="refusal?.detail?.to"
        :to="refusal.detail.to"
        color="neutral"
        variant="outline"
        :label="t('box-office.book.ask.join-page')"
      />
      <UAlert
        v-if="sentForCheck"
        color="success"
        variant="subtle"
        icon="i-lucide-mail-check"
        :title="t('box-office.book.ask.sent')"
        :description="t('box-office.book.ask.sent-help')"
      />
      <p
        v-if="seatsNote(data.seats)"
        class="text-sm font-medium text-highlighted"
      >
        {{ seatsNote(data.seats) }}
      </p>
      <BoxOfficeChooseBand
        v-for="band in data.bands"
        :key="band.bandId"
        :band="band"
      />
      <BoxOfficePassSwap
        v-if="swappable.length && !holdsOwn"
        v-model="swaps"
        :passes="swappable"
        :chosen="kinds"
        :currency="currency"
        @count="setSwapCount"
      />
      <BoxOfficePassCovers
        v-if="viewer.signedIn && swaps.length && !holdsOwn"
        v-model="covered"
        v-model:credit="coverCredit"
        :performance-id="performanceId"
        :swaps="swaps"
        :currency="currency"
      />
      <p
        v-if="swapReferencesMissing"
        class="text-sm text-muted"
      >
        {{ t('box-office.book.swap.references-missing') }}
      </p>
      <BoxOfficePassOffer
        v-for="pass in data.passes.onSale.filter(p => !swappable.includes(p))"
        :key="pass.id"
        v-model="buying"
        :pass="pass"
        :currency="currency"
        :wheelchair="data.passes.wheelchair"
      />
      <BoxOfficeChooseCodes />
      <p
        v-if="pressed && !quantity"
        class="text-sm text-error"
        role="alert"
      >
        {{ t('box-office.book.choose-one') }}
      </p>
      <p
        v-if="companionAlone"
        class="text-sm text-error"
        role="alert"
      >
        {{ t('box-office.book.companion-alone') }}
      </p>
      <p
        v-if="referencesMissing"
        class="text-sm"
        :class="pressed ? 'text-error' : 'text-muted'"
        :role="pressed ? 'alert' : undefined"
      >
        {{ t('box-office.book.references-missing') }}
      </p>
      <p
        v-if="atLimit"
        class="text-sm"
        :class="tooMany ? 'text-error' : 'text-muted'"
        :role="tooMany ? 'alert' : 'status'"
      >
        {{ t('box-office.book.too-many', { count: data.maxPerOrder }) }}
      </p>
      <TurnstileCheck
        ref="turnstile"
        @token="challenge = $event"
      />
      <!-- The button stays in reach while the list scrolls, on the page and in the drawer. -->
      <div class="sticky-bar">
        <UButton
          size="xl"
          class="justify-center max-sm:w-full"
          :loading="busy"
          :disabled="checking"
          :label="holdLabel"
          @click="hold"
        />
      </div>
    </template>
  </div>
</template>
