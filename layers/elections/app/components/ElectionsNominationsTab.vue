<!-- Nominations (screen 14b): every nomination, grouped by seat contest. While nominations are open a
     decision can be changed; once they close only a submitted one is decided, and it stands (N5). -->
<script setup lang="ts">
import type { ElectionConsole, NominationView } from '../../shared/views'

const props = defineProps<{ detail: ElectionConsole }>()

const { t } = useT()
const base = `/api/elections/${encodeURIComponent(props.detail.election.id)}/nominations`
const { data, status, error, refresh } = await useAPI<{ nominations: NominationView[], mayDecide: boolean }>(base, { key: `elections:nominations:${props.detail.election.id}` })
const contests = computed(() => props.detail.contests.filter(c => c.kind === 'seats'))
const of = (contestId: string) => (data.value?.nominations ?? []).filter(n => n.contestId === contestId)
function decidable(n: NominationView): boolean {
  if (!data.value?.mayDecide) return false
  const s = props.detail.election.state
  return s === 'nominations' ? ['submitted', 'valid', 'rejected'].includes(n.state) : s === 'candidates' && n.state === 'submitted'
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <div class="space-y-4">
      <PageSection
        v-for="c in contests"
        :key="c.id"
        :title="c.title"
        :description="t('elections.nominations.count', { count: of(c.id).length })"
      >
        <RecordList
          v-if="of(c.id).length"
          :label="c.title"
          flush
        >
          <ElectionsNominationRow
            v-for="n in of(c.id)"
            :key="n.id"
            :nomination="n"
            :decidable="decidable(n)"
            @decided="refresh()"
          />
        </RecordList>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('elections.nominations.none') }}
        </p>
      </PageSection>
    </div>
  </DataBoundary>
</template>
