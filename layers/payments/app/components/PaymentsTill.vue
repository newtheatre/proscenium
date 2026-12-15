<!-- The till (Box office specification, part 4): Payments' desk component. Each module with something
     to sell at the desk draws its own panel (payments.desk-basket); the till shows what the filled
     panels add up to, makes the one payment for the total in the seller's open session and takes it
     by any way to pay on offer at the desk. Another way is offered only once an attempt is known to
     have failed, so nobody pays twice. After a sale the panels are emptied; after a cancel they are
     emptied too unless the seller unticks the box, so they can try again. A host narrows the till to some modules' panels
     (Box office's Sell shows only its own); live mode draws the panels as tabs over the one basket,
     each with its larger live panel where its module has one. Coming to the till opens the seller's
     session if none is open, at the place this device used last; a strip above the panels says which
     session sales go into and lets the seller move it. The session is the seller's, not the device's:
     every device they sell on shares it, asks after it every few seconds and when shown again, and
     follows its place, while a sale stays with the device that started it.

     The sale is one receipt beside the panels (till proposal, 17 November 2026): grouped by panel,
     with the ways to pay on it, so paying is one press and not "take payment" and then a choice. A
     panel may hand the receipt its own lines (the `receipt` event), which then carry steppers and
     appear at once, before the server has answered with the total. On a narrow screen the receipt
     is a sheet, and a bar at the foot says what was last added, with an undo, and takes payment. -->
<script setup lang="ts">
import type { YourSession } from '../../shared/sessions'
import type { PanelReceipt } from '../../shared/till'
import { PAYMENTS_TILL, usePaymentsTill } from '../composables/usePaymentsTill'
import type { TillPanelEntry } from '../composables/usePaymentsTillBasket'
import { usePaymentsTillSession, type TillRefusal } from '../composables/usePaymentsTillSession'

const props = defineProps<{
  /** The modules whose panels to show; every panel the seller may use when absent. */
  modules?: string[]
  /** Live mode: the panels as tabs, drawn larger. */
  live?: boolean
}>()
const emit = defineEmits<{ settled: [{ intentId: string, amountMinor: number }] }>()

const { t } = useT()
const amounts = await useMoney()
const { data: session, refresh: refreshSession } = await useAPI<YourSession>('/api/payments/session', { key: 'payments:session' })
const refusal = ref<TillRefusal | null>(null)
// The session comes first: whether the till is usable decides whether its panels are asked for.
const place = usePaymentsTillSession({ session, refreshSession, refusal, filled: () => till.basket.filled.value, onNews: () => till.onSessionNews() })
const { data: loaded, status, error, refresh } = await useAPI<{ panels: TillPanelEntry[] }>('/api/payments/till/panels', { key: 'payments:till-panels', immediate: place.usable.value })
const till = usePaymentsTill({ modules: () => props.modules, live: () => !!props.live, place, refreshSession, panels: { data: loaded, refresh }, money: amounts, refusal, settled: paid => emit('settled', paid) })
provide(PAYMENTS_TILL, till)

const { open, usable, nextPlace, move } = place
const { panels, inputs, groups, count, summaryOf, pricingFor, said } = till.basket
const { sale, saleBy, due, paidInPart, taking, settledFor } = till.sale
const { splitting } = till.split
const { cancel } = till.payment
const { link, solo, joined, others, linked, syncLabel, joinTill, disconnect, linkAgain, leaveTill, clash, nameOf, keepMine, keepTheirs, adrift, carryOn } = till.linked
const { beside, tabbed, tab, tabs, clearAll } = till
const { money } = amounts
</script>

<template>
  <div>
    <EmptyState
      v-if="!usable"
      :title="t('payments.screens.till.no-session')"
      :description="t('payments.screens.till.no-session-help')"
      icon="i-lucide-calculator"
    />

    <DataBoundary
      v-else
      :data="loaded"
      :status="status"
      :error="error"
      :skeleton-rows="3"
      @retry="refresh()"
    >
      <template #default>
        <PaymentsTillSessionStrip
          :live="live"
          :since="open && session?.session ? session.session.openedAt : null"
          :place="open && session?.session ? session.session.spaceId : nextPlace"
          :locked="!!sale"
          @move="move"
        >
          <template #link="{ compact, testid }">
            <PaymentsTillLinkMenu
              v-if="link.connected.value"
              :live="live"
              :compact="compact"
              :testid="testid"
              :label="syncLabel"
              :linked="linked"
              :solo="solo"
              :others="others"
              :device-name="link.deviceName.value"
              :host="joined?.name ?? null"
              :join="joinTill"
              @rename="link.rename"
              @disconnect="disconnect"
              @link="linkAgain"
              @leave="leaveTill"
            />
          </template>
        </PaymentsTillSessionStrip>
        <PaymentsHandBack
          :live="live"
          class="mb-6"
        />
        <PaymentsTillAlerts
          :clash="clash ? nameOf(clash.by) : null"
          :adrift="adrift"
          :elsewhere="sale && saleBy ? nameOf(saleBy) : null"
          @keep-mine="keepMine"
          @keep-theirs="keepTheirs"
          @carry-on="carryOn"
        />
        <EmptyState
          v-if="!panels.length"
          :title="t('payments.screens.till.no-panels')"
          :description="t('payments.screens.till.no-panels-help')"
          icon="i-lucide-shopping-basket"
        />
        <div
          v-else
          :class="live ? 'text-lg' : undefined"
        >
          <!-- While a payment is being taken nothing in the sale can change: the panels say so plainly. -->
          <UAlert
            v-if="sale"
            color="info"
            variant="subtle"
            icon="i-lucide-lock"
            class="mb-4"
            :title="t('payments.screens.till.in-progress', { amount: money(due) })"
            :description="t('payments.screens.till.in-progress-help')"
            :actions="paidInPart || beside ? [] : [{ label: t('payments.screens.till.cancel-button'), color: 'neutral', variant: 'outline', disabled: taking, onClick: cancel }]"
          />
          <div
            class="grid grid-cols-1 gap-6"
            :class="live ? 'min-[900px]:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]' : 'lg:grid-cols-[minmax(0,1fr)_22rem]'"
          >
            <!-- Every panel stays mounted, so a tab keeps what was put in it while another is shown. -->
            <UTabs
              v-if="tabbed"
              v-model="tab"
              :inert="!!sale || adrift"
              :class="sale ? 'opacity-40' : undefined"
              :items="tabs"
              :unmount-on-hide="false"
              size="xl"
              variant="link"
              class="min-w-0"
              :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
            >
              <template #panel="{ item }">
                <component
                  :is="panels.find(p => p.id === item.value)!.component"
                  v-model="inputs[item.value]"
                  class="pt-4"
                  :locked="!!sale || adrift"
                  :summary="summaryOf(item.value)"
                  :settled="settledFor(item.value)"
                  :pricing="pricingFor(panels.find(p => p.id === item.value))"
                  @receipt="(r: PanelReceipt | null) => said(item.value, r)"
                />
              </template>
            </UTabs>
            <div
              v-else
              class="min-w-0 space-y-6"
              :class="sale ? 'opacity-40' : undefined"
              :inert="!!sale || adrift"
            >
              <!-- A till narrowed to one panel sits under a page already named for it. -->
              <component
                :is="panels[0]!.component"
                v-if="modules && panels.length === 1"
                v-model="inputs[panels[0]!.id]"
                :locked="!!sale || adrift"
                :summary="summaryOf(panels[0]!.id)"
                :settled="settledFor(panels[0]!.id)"
                :pricing="pricingFor(panels[0])"
                @receipt="(r: PanelReceipt | null) => said(panels[0]!.id, r)"
              />
              <template v-else>
                <PageSection
                  v-for="p in panels"
                  :key="p.id"
                  :title="t(p.label)"
                >
                  <component
                    :is="p.component"
                    v-model="inputs[p.id]"
                    :locked="!!sale || adrift"
                    :summary="summaryOf(p.id)"
                    :settled="settledFor(p.id)"
                    :pricing="pricingFor(p)"
                    @receipt="(r: PanelReceipt | null) => said(p.id, r)"
                  />
                </PageSection>
              </template>
            </div>

            <aside
              v-if="beside"
              :class="live ? 'hidden min-[900px]:sticky min-[900px]:top-16 min-[900px]:block min-[900px]:self-start' : 'hidden lg:sticky-panel lg:block'"
              :aria-label="t('payments.screens.till.total-label')"
            >
              <PageSection :title="t('payments.screens.till.sale', { count })">
                <template
                  v-if="groups.length && !sale && !splitting"
                  #actions
                >
                  <UButton
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    :label="t('payments.screens.till.clear')"
                    @click="clearAll"
                  />
                </template>
                <PaymentsTillReceipt />
              </PageSection>
            </aside>
          </div>

          <!-- No room beside the panels: the sale is in reach of a thumb, and opens as a sheet. -->
          <PaymentsTillFootBar v-if="!beside" />
        </div>
      </template>
    </DataBoundary>
  </div>
</template>
