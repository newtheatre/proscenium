<!-- One contest on the ballot paper, marked the way its method counts (B4), with the candidates'
     manifestos folded above the choices so a voter can read them without leaving the paper. -->
<script setup lang="ts">
import type { Candidate, PaperContest } from '../../shared/views'

const props = withDefaults(defineProps<{ contest: PaperContest, candidates?: Candidate[] }>(), { candidates: () => [] })
const choices = defineModel<string[]>({ required: true })

const { t } = useT()
const kind = computed(() => ballotKind(props.contest))
const withManifesto = computed(() => props.candidates.filter(c => c.manifesto))
const description = computed(() => kind.value === 'motion' ? t('elections.contest-kinds.motion') : t('elections.contests.seats', { count: props.contest.seats }))
</script>

<template>
  <PageSection
    :title="contest.title"
    :description="description"
  >
    <UCollapsible
      v-if="withManifesto.length"
      class="mb-4"
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-scroll-text"
        trailing-icon="i-lucide-chevron-down"
        :label="t('elections.ballot.manifestos')"
      />
      <template #content>
        <div class="mt-3">
          <ElectionsCandidates
            :candidates="withManifesto"
            unfolded
          />
        </div>
      </template>
    </UCollapsible>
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
