<!-- Your posts (GV-22): the person's terms of office, current and upcoming first, then past ones; how
     each current term is named on the public page, changed at any time; resigning; and packs to take over. -->
<script setup lang="ts">
import type { MyTerm } from '../../../../shared/governance'

interface IncomingPack { id: string, postName: string, state: 'ready' | 'received' }

const { t } = useT()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<{ terms: MyTerm[], handovers: IncomingPack[] }>('/api/governance/mine', { key: 'governance:mine' })
const listing = ref<MyTerm | null>(null)
const resigning = ref<MyTerm | null>(null)
const listingOpen = ref(false)
const resignOpen = ref(false)
const TONES = { 'in-office': 'success', 'upcoming': 'info', 'ended': 'neutral' } as const

function dates(term: MyTerm): string {
  const to = term.lastDay ? day(term.lastDay) : t('governance.post-record.open-ended')
  return [term.bodyName, t(`governance.capacities.${term.capacity}`), t('governance.post-record.dates', { from: day(term.startsOn), to })].join(' · ')
}
function listedAs(term: MyTerm): string {
  if (!term.answered) return t('governance.mine.not-chosen')
  return term.showName ? t('governance.mine.named', { name: term.displayName ?? t('governance.mine.own-name') }) : t('governance.mine.not-named')
}
function changeListing(term: MyTerm) {
  listing.value = term
  listingOpen.value = true
}
function resign(term: MyTerm) {
  resigning.value = term
  resignOpen.value = true
}
</script>

<template>
  <PageFrame
    :title="t('governance.navigation.mine.label')"
    :description="t('governance.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <PageSection
        v-if="data?.handovers.length"
        :title="t('governance.mine.handovers')"
        :description="t('governance.mine.handovers-help')"
        class="mb-6"
      >
        <RecordList flush>
          <RecordListItem
            v-for="h in data.handovers"
            :key="h.id"
            :name="t('governance.handover-record.title', { post: h.postName })"
            :to="`/account/posts/handover/${h.id}`"
          >
            <StatusBadge
              :tone="h.state === 'ready' ? 'info' : 'success'"
              :label="t(`governance.handover-states.${h.state}`)"
            />
          </RecordListItem>
        </RecordList>
      </PageSection>
      <EmptyState
        v-if="!data?.terms.length"
        icon="i-lucide-landmark"
        :title="t('governance.mine.none')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <PageSection
          v-for="term in data.terms"
          :key="term.id"
          :title="term.postName"
          :description="dates(term)"
        >
          <template #actions>
            <StatusBadge
              :tone="TONES[term.state]"
              :label="t(`governance.term-states.${term.state}`)"
            />
          </template>
          <div
            v-if="term.state !== 'ended'"
            class="space-y-3"
          >
            <p>{{ listedAs(term) }}</p>
            <div class="flex flex-wrap gap-2">
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-eye"
                :label="t('governance.mine.change-listing')"
                :aria-label="t('governance.mine.change-listing-for', { post: term.postName })"
                @click="changeListing(term)"
              />
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-log-out"
                :label="t('governance.mine.resign')"
                :aria-label="t('governance.mine.resign-from', { post: term.postName })"
                @click="resign(term)"
              />
            </div>
          </div>
        </PageSection>
      </div>
    </DataBoundary>
    <GovernanceListingDialog
      v-model:open="listingOpen"
      :term="listing"
      @saved="refresh()"
    />
    <GovernanceResignDialog
      v-model:open="resignOpen"
      :term="resigning"
      @saved="refresh()"
    />
  </PageFrame>
</template>
