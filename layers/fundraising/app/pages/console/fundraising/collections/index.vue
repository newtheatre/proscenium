<!-- Collections for other charities (screen 25, FR-53, SD8): cash collected on a charity's behalf,
     counted by one person and checked by a second, held until it is handed over. It is never the
     theatre's money, so it is in no total or claim. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

interface Collection { id: string, beneficiaryName: string, collectedOn: string, totalMinor: number, currency: string, countedBy: string, countedByName: string | null, checkedByName: string | null, handedOverOn: string | null, state: 'counted' | 'held' | 'handed-over' }

const { t } = useT()
const { money } = useMoneyText()
const { day } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ enabled: boolean, collections: Collection[], you: string | null }>('/api/fundraising/collections', { key: 'fundraising:collections' })
const recording = ref(false)
const stepping = ref<{ collection: Collection, step: 'check' | 'hand-over' } | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed(() => (data.value?.collections ?? []).filter(c => c.state !== 'handed-over'))
const done = computed(() => (data.value?.collections ?? []).filter(c => c.state === 'handed-over'))
const TONES = { 'counted': 'neutral', 'held': 'warning', 'handed-over': 'success' } as const
const describe = (c: Collection) => [
  money(c.totalMinor, c.currency),
  t('fundraising.collection.collected-on', { date: day(c.collectedOn) }),
  c.checkedByName ? t('fundraising.collection.counted-by-two', { first: c.countedByName ?? '', second: c.checkedByName }) : t('fundraising.collection.counted-by', { name: c.countedByName ?? '' }),
  c.handedOverOn ? t('fundraising.collection.handed-over-on', { date: day(c.handedOverOn) }) : null,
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
  if (c.state === 'held') return [[{ label: t('fundraising.collection.step.hand-over'), icon: 'i-lucide-hand-coins', onSelect: () => { stepping.value = { collection: c, step: 'hand-over' } } }]]
  if (c.state !== 'counted') return []
  const check = c.countedBy === data.value?.you ? [] : [{ label: t('fundraising.collection.step.check'), icon: 'i-lucide-check-check', onSelect: () => { stepping.value = { collection: c, step: 'check' } } }]
  return [check, [{ label: t('fundraising.collection.discard'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void discard(c) } }]].filter(g => g.length)
}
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
        <RecordList :label="t('fundraising.navigation.collections.label')">
          <RecordListItem
            v-for="c in open"
            :key="c.id"
            icon="i-lucide-coins"
            :name="c.beneficiaryName"
            :description="describe(c)"
          >
            <StatusBadge
              :tone="TONES[c.state]"
              :label="t(`fundraising.collection.states.${c.state}`)"
            />
            <RowActions
              :items="menu(c)"
              :label="t('fundraising.collection.actions', { name: c.beneficiaryName })"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('fundraising.collections.handed-over')"
          :count="done.length"
        >
          <RecordList :label="t('fundraising.collections.handed-over')">
            <RecordListItem
              v-for="c in done"
              :key="c.id"
              icon="i-lucide-hand-coins"
              :name="c.beneficiaryName"
              :description="describe(c)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FundraisingCollectionDialog
      v-model:open="recording"
      @saved="refresh()"
    />
    <FundraisingCollectionStepDialog
      :stepping="stepping"
      @close="stepping = null"
      @saved="refresh()"
    />
  </PageFrame>
</template>
