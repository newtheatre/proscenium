<!-- One contest on the ballot paper, marked the way its method counts (B4). -->
<script setup lang="ts">
import type { PaperContest } from '../../shared/views'

const props = defineProps<{ contest: PaperContest }>()
const choices = defineModel<string[]>({ required: true })

const { t } = useT()
const kind = computed(() => ballotKind(props.contest))
const description = computed(() => kind.value === 'motion' ? t('elections.contest-kinds.motion') : t('elections.contests.seats', { count: props.contest.seats }))
</script>

<template>
  <PageSection
    :title="contest.title"
    :description="description"
  >
    <ElectionsRankedChoice
      v-if="kind === 'ranked'"
      v-model="choices"
      :contest="contest"
    />
    <ElectionsMarksChoice
      v-else-if="kind === 'marks'"
      v-model="choices"
      :contest="contest"
    />
    <ElectionsMotionChoice
      v-else
      v-model="choices"
      :contest="contest"
    />
    <template #footer>
      <p class="text-sm text-muted">
        {{ t('elections.ballot.skip') }}
      </p>
    </template>
  </PageSection>
</template>
