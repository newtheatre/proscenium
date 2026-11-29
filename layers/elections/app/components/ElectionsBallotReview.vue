<!-- The review step (screen 6): every contest with what the voter chose, a way back to change one,
     and the one press that casts the paper. -->
<script setup lang="ts">
import type { PaperContest } from '../../shared/views'

const props = defineProps<{ contests: PaperContest[], chosen: (contestId: string) => string[] }>()
const emit = defineEmits<{ change: [index: number], cast: [] }>()

const { t } = useT()
function said(c: PaperContest): string {
  const list = props.chosen(c.contestId)
  if (!list.length) return t('elections.review.blank')
  const name = (id: string) => id === 'ron' ? t('elections.ballot.ron-short') : ['yes', 'no', 'abstain'].includes(id) ? t(`elections.ballot.answers.${id}`) : c.candidates.find(x => x.id === id)?.ballotName ?? id
  return ballotKind(c) === 'ranked' ? list.map((id, i) => `${i + 1}. ${name(id)}`).join(', ') : list.map(name).join(', ')
}
</script>

<template>
  <PageSection
    :title="t('elections.review.title')"
    :description="t('elections.review.check')"
  >
    <RecordList
      :label="t('elections.review.title')"
      flush
    >
      <RecordListItem
        v-for="(c, i) in contests"
        :key="c.contestId"
        :name="c.title"
        :description="said(c)"
      >
        <template #trailing>
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('elections.review.change')"
            :aria-label="t('elections.review.change-for', { title: c.title })"
            @click="emit('change', i)"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <template #footer>
      <UButton
        icon="i-lucide-vote"
        size="lg"
        loading-auto
        :label="t('elections.review.cast')"
        @click="emit('cast')"
      />
    </template>
  </PageSection>
</template>
