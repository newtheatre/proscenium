<!-- A stocktake (S10). While counting: a line per item, counted in the unit people count in (a part
     is fine: 2.5 bottles); for an item with full and empty weights, the full ones are counted and the
     open one weighed, and the two are added. Each line is saved a moment after it is typed and keeps
     the level at that moment as what was expected, so a sale made after a line was counted is allowed
     for. The level is shown beside it unless counts are blind; a line can be taken out of the count.
     Once submitted, the review: expected, counted, the difference and its value, and a reason for
     each line that differs (needed above a set value); someone who approves counts approves it, after
     seeing what was found and what is missing, or sends it back. Approved or abandoned, it is a
     record. -->
<script setup lang="ts">
import type { StocktakeLine, StocktakeState } from '../../../../../composables/useBarStocktakeCount'

interface Stocktake { id: string, locationId: string, location: string, state: StocktakeState, category: string | null, startedBy: string, submittedBy: string | null, approvedBy: string | null, startedAt: number, submittedAt: number | null, approvedAt: number | null, varianceValueMinor: number | null }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { dateTime } = useDates()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => route.params.id as string)
const { data, status, error, refresh } = await useAPI<{ stocktake: Stocktake, lines: StocktakeLine[], blind: boolean, reasons: { id: string, label: string }[], can: { approve: boolean, ownCount: boolean }, selfApproveUnderMinor: number, reasonOverMinor: number }>(
  () => `/api/bar/stocktakes/${id.value}`,
  { key: `bar:stocktake:${id.value}` },
)
const state = computed(() => data.value?.stocktake.state)
const tone = (s: StocktakeState) => ({ counting: 'info', submitted: 'warning', approved: 'success', abandoned: 'neutral' } as const)[s]

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
async function attempt(work: () => Promise<void>) {
  refusal.value = null
  busy.value = true
  try {
    await work()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}

// Counting: each line is saved a moment after it is typed.
const { entries, counted, saving, workedText, flushAll, hold, markSaved } = useBarStocktakeCount({
  lines: () => data.value?.lines,
  counting: () => state.value === 'counting',
  send: async (lines) => {
    try {
      await $api(`/api/bar/stocktakes/${id.value}/counts` as string, { method: 'POST', body: { lines } })
      refusal.value = null
    }
    catch (e) {
      refusal.value = toRefusal(e)
      throw e
    }
  },
})
const submit = () => attempt(async () => {
  await flushAll()
  await $api(`/api/bar/stocktakes/${id.value}/submit` as string, { method: 'POST', body: {} })
  toast.add({ title: t('bar.screens.stocktakes.submitted'), color: 'success' })
  await refresh()
})
const takeOut = (l: StocktakeLine) => attempt(async () => {
  hold(l.id)
  await $api(`/api/bar/stocktakes/${id.value}/counts` as string, { method: 'POST', body: { lines: [{ lineId: l.id, notCounted: true }] } })
  toast.add({ title: t('bar.screens.stocktakes.taken-out', { name: l.name }), color: 'success' })
  markSaved(l.id)
  await flushAll()
  await refresh()
})

// Review.
const setReason = (l: StocktakeLine, reasonTermId: string | null) => attempt(async () => {
  await $api(`/api/bar/stocktakes/${id.value}/reasons` as string, { method: 'POST', body: { lines: [{ lineId: l.id, reasonTermId }] } })
  l.reasonTermId = reasonTermId
})
const differs = (l: StocktakeLine) => l.counted !== null && l.expected !== null && l.counted !== l.expected
const changing = computed(() => (data.value?.lines ?? []).filter(differs).length)
// What the count found and what is missing, by value, apart: a net figure hides both.
const found = computed(() => (data.value?.lines ?? []).reduce((sum, l) => sum + Math.max(0, l.varianceValueMinor ?? 0), 0))
const missing = computed(() => (data.value?.lines ?? []).reduce((sum, l) => sum - Math.min(0, l.varianceValueMinor ?? 0), 0))
const needsReason = (l: StocktakeLine) => differs(l) && !l.reasonTermId && Math.abs(l.varianceValueMinor ?? 0) > (data.value?.reasonOverMinor ?? Infinity)
const askedForReasons = ref(false)
const reasonError = (l: StocktakeLine) => askedForReasons.value && needsReason(l) ? t('bar.screens.stocktakes.reason-needed', { amount: money(data.value!.reasonOverMinor) }) : undefined
async function approve() {
  refusal.value = null
  const unexplained = (data.value?.lines ?? []).filter(needsReason).length
  if (unexplained) {
    askedForReasons.value = true
    refusal.value = { status: 422, code: 'bar.stocktake.reason-needed', reason: t('bar.screens.stocktakes.reasons-needed', { count: unexplained, amount: money(data.value!.reasonOverMinor) }) }
    return
  }
  const ok = await confirm({
    verb: t('bar.screens.stocktakes.approve-verb'),
    thing: t('bar.screens.stocktakes.this-count'),
    consequence: t('bar.screens.stocktakes.approve-consequence', { count: changing.value, found: money(found.value), missing: money(missing.value), net: money(found.value - missing.value) }),
    button: t('bar.screens.stocktakes.approve', { count: changing.value }),
  })
  if (!ok) return
  await attempt(async () => {
    const answer = await $api<{ changed: number }>(`/api/bar/stocktakes/${id.value}/approve` as string, { method: 'POST', body: {} })
    toast.add({ title: t('bar.screens.stocktakes.approved', { count: answer.changed }), color: 'success' })
    await refresh()
  })
}
const sendBack = () => attempt(async () => {
  await $api(`/api/bar/stocktakes/${id.value}/send-back` as string, { method: 'POST', body: {} })
  toast.add({ title: t('bar.screens.stocktakes.sent-back'), color: 'success' })
  await refresh()
})
async function abandon() {
  const ok = await confirm({ verb: t('bar.screens.stocktakes.abandon'), thing: t('bar.screens.stocktakes.this-count'), consequence: t('bar.screens.stocktakes.abandon-consequence'), button: t('bar.screens.stocktakes.abandon') })
  if (!ok) return
  await attempt(async () => {
    await $api(`/api/bar/stocktakes/${id.value}/abandon` as string, { method: 'POST', body: {} })
    await router.push('/console/bar/stock/stocktakes')
  })
}

const title = computed(() => data.value
  ? t('bar.screens.stocktakes.title', { location: data.value.stocktake.location, what: data.value.stocktake.category ?? t('bar.screens.stocktakes.everything') })
  : t('bar.screens.stocktakes.list-title'))
const showReview = computed(() => state.value !== 'counting' && (data.value?.lines ?? []).some(l => l.expected !== null))
const facts = computed(() => {
  const s = data.value?.stocktake
  if (!s) return []
  return [
    { label: t('bar.screens.stocktakes.started'), value: `${dateTime(s.startedAt)} · ${s.startedBy}` },
    ...(s.submittedAt ? [{ label: t('bar.screens.stocktakes.submitted-at'), value: `${dateTime(s.submittedAt)} · ${s.submittedBy ?? ''}` }] : []),
    ...(s.approvedAt ? [{ label: t('bar.screens.stocktakes.approved-at'), value: `${dateTime(s.approvedAt)} · ${s.approvedBy ?? ''}` }] : []),
    ...(showReview.value ? [{ label: t('bar.screens.stocktakes.found'), value: money(found.value) }, { label: t('bar.screens.stocktakes.missing'), value: money(missing.value) }] : []),
    ...(s.varianceValueMinor !== null && s.state !== 'counting' ? [{ label: t('bar.screens.stocktakes.difference'), value: money(s.varianceValueMinor) }] : []),
  ]
})
</script>

<template>
  <PageFrame
    :title="title"
    long-title
    :trail="[{ label: t('bar.navigation.stock-levels.label'), to: '/console/bar/stock' }, { label: t('bar.screens.stock-tabs.counts'), to: '/console/bar/stock/stocktakes' }]"
  >
    <template #status>
      <StatusBadge
        v-if="data"
        :tone="tone(data.stocktake.state)"
        :label="t(`bar.screens.stocktakes.states.${data.stocktake.state}`)"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <FactStrip :facts="facts" />
          <RefusalNotice :refusal="refusal" />

          <BarStocktakeCount
            v-if="d.stocktake.state === 'counting'"
            v-model:entries="entries"
            :lines="d.lines"
            :blind="d.blind"
            :worked-text="workedText"
            @submit="submit"
            @take-out="takeOut"
          />

          <PageSection
            v-else-if="showReview"
            :title="t('bar.screens.stocktakes.review')"
            :description="d.stocktake.state === 'submitted' ? t('bar.screens.stocktakes.review-help', { amount: money(d.reasonOverMinor) }) : undefined"
          >
            <BarStocktakeReview
              :lines="d.lines"
              :submitted="d.stocktake.state === 'submitted'"
              :reasons="d.reasons"
              :reason-error="reasonError"
              @reason="setReason"
            />
          </PageSection>
          <p
            v-else-if="d.stocktake.state === 'submitted'"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.stocktakes.waiting') }}
          </p>
          <p
            v-if="d.stocktake.state === 'submitted' && d.can.approve && d.can.ownCount"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.stocktakes.own-count', { amount: money(Math.abs(d.stocktake.varianceValueMinor ?? 0)), limit: money(d.selfApproveUnderMinor) }) }}
          </p>
          <p
            v-if="d.stocktake.state === 'abandoned'"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.stocktakes.abandoned-note') }}
          </p>
        </div>
      </template>
    </DataBoundary>
    <template
      v-if="state === 'counting' || state === 'submitted'"
      #footer
    >
      <div class="flex flex-wrap items-center gap-2">
        <template v-if="state === 'counting'">
          <UButton
            type="submit"
            form="bar-stocktake-count"
            :loading="busy"
            :label="t('bar.screens.stocktakes.submit', { counted, total: data?.lines.length ?? 0 })"
          />
          <span
            class="text-sm text-muted"
            role="status"
          >{{ saving ? t('bar.screens.stocktakes.saving') : t('bar.screens.stocktakes.saves-as-typed') }}</span>
        </template>
        <template v-else-if="data?.can.approve">
          <UButton
            v-if="!data.can.ownCount"
            :loading="busy"
            :label="t('bar.screens.stocktakes.approve', { count: changing })"
            @click="approve"
          />
          <UButton
            color="neutral"
            variant="outline"
            :loading="busy"
            :label="t('bar.screens.stocktakes.send-back')"
            @click="sendBack"
          />
        </template>
        <UButton
          color="error"
          variant="ghost"
          :label="t('bar.screens.stocktakes.abandon')"
          @click="abandon"
        />
      </div>
    </template>
  </PageFrame>
</template>
