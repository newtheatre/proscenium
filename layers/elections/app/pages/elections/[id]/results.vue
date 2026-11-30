<!-- Results (screen 9): from declaration, each contest's result for the results audience, with the
     turnout against those entitled at close; someone who voted, or a candidate, may challenge one (EL-25). -->
<script setup lang="ts">
import type { ContestResult, Results } from '../../../../shared/views'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Results>(() => `/api/elections/${encodeURIComponent(id.value)}/results`, { key: `elections:results:${id.value}` })
const challenging = ref<ContestResult | null>(null)
const challengeOpen = ref(false)
function challenge(r: ContestResult) {
  challenging.value = r
  challengeOpen.value = true
}
const trail = computed(() => [{ label: t('elections.page.title'), to: `/elections/${encodeURIComponent(id.value)}` }])
</script>

<template>
  <PageFrame
    :title="t('elections.results.title')"
    :trail="trail"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: results }">
        <ElectionsResults
          :results="results"
          @challenge="challenge"
        />
        <ElectionsChallengeDialog
          v-model:open="challengeOpen"
          :result="challenging"
          @challenged="refresh()"
        />
      </template>
    </DataBoundary>
  </PageFrame>
</template>
