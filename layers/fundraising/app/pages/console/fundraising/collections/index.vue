<!-- Collections (screen 25, FR-39, FR-53): cash counted by one person and checked by a second, then
     banked into a fund as donations, or held for another charity until handed over (SD8), never in
     the theatre's totals. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

interface Collection {
  id: string
  beneficiaryName: string | null
  fundId: string | null
  fundName: string | null
  collectedOn: string
  totalMinor: number
  overLimitMinor: number
  currency: string
  countedBy: string
  countedByName: string | null
  checkedByName: string | null
  handedOverOn: string | null
  bankedOn: string | null
  state: 'counted' | 'held' | 'handed-over' | 'banked'
}
interface Listing { enabled: boolean, forFunds: boolean, forCharities: boolean, collections: Collection[], funds: { id: string, name: string }[], accounts: { id: string, label: string }[], buildings: { id: string, name: string }[], you: string | null, canCorrect: boolean }

const { t } = useT()
const { money } = useMoneyText()
const { day } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<Listing>('/api/fundraising/collections', { key: 'fundraising:collections' })
const recording = ref(false)
const stepping = ref<{ collection: Collection, step: 'check' | 'hand-over' | 'bank' } | null>(null)
const correcting = ref<Collection | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const finished = (c: Collection) => c.state === 'handed-over' || c.state === 'banked'
const open = computed(() => (data.value?.collections ?? []).filter(c => !finished(c)))
const done = computed(() => (data.value?.collections ?? []).filter(finished))
const TONES = { 'counted': 'neutral', 'held': 'warning', 'handed-over': 'success', 'banked': 'success' } as const
const nameOf = (c: Collection) => c.beneficiaryName ?? c.fundName ?? ''
const describe = (c: Collection) => [
  t('fundraising.collection.collected-on', { date: day(c.collectedOn) }),
  c.checkedByName ? t('fundraising.collection.counted-by-two', { first: c.countedByName ?? '', second: c.checkedByName }) : t('fundraising.collection.counted-by', { name: c.countedByName ?? '' }),
  c.overLimitMinor ? t('fundraising.collection.over-limit-of', { amount: money(c.overLimitMinor, c.currency) }) : null,
  c.handedOverOn ? t('fundraising.collection.handed-over-on', { date: day(c.handedOverOn) }) : null,
  c.bankedOn ? t('fundraising.collection.banked-on', { date: day(c.bankedOn) }) : null,
].filter(Boolean).join(' · ')

async function discard(c: Collection) {
  refusal.value = null
  try {
    await $api(`/api/fundraising/collections/${c.id}` as string, { method: 'DELETE', body: {} })
    toast.add({ title: t('fundraising.collection.discarded'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const menu = (c: Collection): DropdownMenuItem[][] => {
  if (c.state === 'held') {
    const next = c.fundId ? 'bank' : 'hand-over'
    return [[{ label: t(`fundraising.collection.step.${next}`), icon: c.fundId ? 'i-lucide-landmark' : 'i-lucide-hand-coins', onSelect: () => { stepping.value = { collection: c, step: next } } }]]
  }
  if (c.state !== 'counted') return []
  const check = c.countedBy === data.value?.you ? [] : [{ label: t('fundraising.collection.step.check'), icon: 'i-lucide-check-check', onSelect: () => { stepping.value = { collection: c, step: 'check' } } }]
  return [check, [{ label: t('fundraising.collection.discard'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void discard(c) } }]].filter(g => g.length)
}
// SD8: one handed over is fixed, so only a fundraising manager corrects it.
const finishedMenu = (c: Collection): DropdownMenuItem[][] => data.value?.canCorrect && c.state === 'handed-over'
  ? [[{ label: t('fundraising.collection.correct.action'), icon: 'i-lucide-pencil', onSelect: () => { correcting.value = c } }]]
  : []
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.collections.label')">
    <template
      v-if="data?.enabled"
      #primary
    >
      <UButton
        icon="i-lucide-plus"
        :label="t('fundraising.collection.new')"
        @click="recording = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.enabled && !data?.collections.length"
        icon="i-lucide-coins"
        :title="t('fundraising.collections.off')"
        :description="t('fundraising.collections.off-help')"
      />
      <EmptyState
        v-else-if="!data?.collections.length"
        icon="i-lucide-coins"
        :title="t('fundraising.collections.empty')"
        :description="t('fundraising.collections.empty-help')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <RefusalNotice :refusal="refusal" />
        <EmptyState
          v-if="!open.length"
          icon="i-lucide-check-check"
          :title="t('fundraising.collections.none-open')"
          :description="t('fundraising.collections.none-open-help')"
        />
        <RecordList
          v-else
          :label="t('fundraising.navigation.collections.label')"
        >
          <RecordListItem
            v-for="c in open"
            :key="c.id"
            icon="i-lucide-coins"
            :name="nameOf(c)"
            :description="describe(c)"
          >
            <StatusBadge
              :tone="TONES[c.state]"
              :label="t(`fundraising.collection.states.${c.state}`)"
            />
            <span class="ms-auto font-medium tabular-nums">{{ money(c.totalMinor, c.currency) }}</span>
            <template #trailing>
              <RowActions
                :items="menu(c)"
                :label="t('fundraising.collection.actions', { name: nameOf(c) })"
              />
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('fundraising.collections.finished')"
          :count="done.length"
        >
          <RecordList :label="t('fundraising.collections.finished')">
            <RecordListItem
              v-for="c in done"
              :key="c.id"
              icon="i-lucide-hand-coins"
              :name="nameOf(c)"
              :description="describe(c)"
              muted
            >
              <span class="ms-auto tabular-nums">{{ money(c.totalMinor, c.currency) }}</span>
              <template
                v-if="finishedMenu(c).length"
                #trailing
              >
                <RowActions
                  :items="finishedMenu(c)"
                  :label="t('fundraising.collection.actions', { name: nameOf(c) })"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FundraisingCollectionDialog
      v-model:open="recording"
      :for-funds="data?.forFunds ?? false"
      :for-charities="data?.forCharities ?? false"
      :funds="data?.funds ?? []"
      :buildings="data?.buildings ?? []"
      @saved="refresh()"
    />
    <FundraisingCollectionStepDialog
      :stepping="stepping"
      :accounts="data?.accounts ?? []"
      @close="stepping = null"
      @saved="refresh()"
    />
    <FundraisingCollectionCorrectDialog
      :collection="correcting"
      @close="correcting = null"
      @saved="refresh()"
    />
  </PageFrame>
</template>
