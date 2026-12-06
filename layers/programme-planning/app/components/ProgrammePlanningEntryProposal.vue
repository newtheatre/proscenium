<!-- Screen 6: the proposal an entry came from, as the proposer answered it, so it is read and decided on
     one page. Draws nothing for an entry added by hand, or for somebody who may not read the call's responses. -->
<script setup lang="ts">
import type { FormsAnswers } from '#components'

type AnswersProps = InstanceType<typeof FormsAnswers>['$props']
interface Proposal { definition: AnswersProps['definition'], answers: AnswersProps['answers'] }

const props = defineProps<{ entryId: string, applicant: string | null }>()
const { t } = useT()
const { data } = await useAPI<{ proposal: Proposal | null }>(() => `/api/programme-planning/entries/${encodeURIComponent(props.entryId)}/proposal`, {
  key: `programme-planning:proposal:${props.entryId}`,
  default: () => ({ proposal: null }),
})
</script>

<template>
  <PageSection
    v-if="data?.proposal"
    :title="t('programme-planning.entry-page.proposal')"
    :description="applicant ? t('programme-planning.entry-page.proposal-from', { name: applicant }) : undefined"
  >
    <FormsAnswers
      :definition="data.proposal.definition"
      :answers="data.proposal.answers"
    />
  </PageSection>
</template>
