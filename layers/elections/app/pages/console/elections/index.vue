<!-- Elections (screen 12): every election, newest voting first, with its state, voting window and,
     for whoever may see counts, how many have voted. Final and cancelled ones sit below a divider.
     Managers start a new one here. -->
<script setup lang="ts">
import type { ElectionListing } from '../../../../shared/views'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<ElectionListing>('/api/elections', { key: 'elections:list' })
const DONE = ['final', 'cancelled']
const showDone = ref(false)
const current = computed(() => (data.value?.elections ?? []).filter(e => !DONE.includes(e.state)))
const done = computed(() => (data.value?.elections ?? []).filter(e => DONE.includes(e.state)))
// Turnout is a column only for someone who may see a count; otherwise every row would say "Not shown".
const anyTurnout = computed(() => (data.value?.elections ?? []).some(e => e.turnout))
</script>

<template>
  <PageFrame :title="t('elections.navigation.elections.label')">
    <template #primary>
      <UButton
        v-if="data?.mayManage"
        icon="i-lucide-plus"
        to="/console/elections/new"
        :label="t('elections.list.new')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.elections.length"
        icon="i-lucide-vote"
        :title="t('elections.list.none.title')"
        :description="t('elections.list.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <ElectionsTable
          v-if="current.length"
          :rows="current"
          :label="t('elections.navigation.elections.label')"
          :show-turnout="anyTurnout"
        />
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('elections.list.none-current') }}
        </p>
        <CollapsibleDivider
          v-if="done.length"
          v-model:open="showDone"
          :label="t('elections.list.done')"
          :count="done.length"
        />
        <ElectionsTable
          v-if="showDone && done.length"
          :rows="done"
          :label="t('elections.list.done')"
          :show-turnout="anyTurnout"
        />
      </div>
    </DataBoundary>
  </PageFrame>
</template>
