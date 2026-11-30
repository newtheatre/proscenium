<!-- Results (screen 14e): what was declared, as the results audience sees it; answering a challenge (EL-25);
     and Start the terms for a final result whose post was off when it became final (EL-26). -->
<script setup lang="ts">
import type { ContestResult, Results } from '../../shared/views'

const props = defineProps<{ electionId: string, mayRun: boolean }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const { data, status, error, refresh } = await useAPI<Results>(`/api/elections/${encodeURIComponent(props.electionId)}/results`, { key: `elections:results:${props.electionId}` })
const answering = ref<ContestResult | null>(null)
const answerOpen = ref(false)
function answer(r: ContestResult) {
  answering.value = r
  answerOpen.value = true
}
async function apply(r: ContestResult) {
  if (!await send(`/api/elections/results/${encodeURIComponent(r.resultId)}/apply`)) return
  toast.add({ title: t('elections.results.applied-toast', { post: r.subject?.label ?? r.title }), color: 'success' })
  await refresh()
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: results }">
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <ElectionsResults
          :results="results"
          show-applied
          :may-apply="mayRun"
          :may-answer="mayRun"
          @apply="apply"
          @answer="answer"
        />
        <ElectionsAnswerDialog
          v-model:open="answerOpen"
          :result="answering"
          @answered="refresh()"
        />
      </div>
    </template>
  </DataBoundary>
</template>
