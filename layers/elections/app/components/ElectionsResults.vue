<!-- The declared results (screens 9 and 14e): for each contest who was elected, any unfilled seats,
     whether a motion was carried with its votes for, against and abstaining and the turnout, challenges
     (EL-25), and (console) whether a final result has started its post's terms. -->
<script setup lang="ts">
import type { ContestResult, Results } from '../../shared/views'

const props = defineProps<{ results: Results, /** Console only: whether each post's terms have started. */ showApplied?: boolean, mayApply?: boolean, mayAnswer?: boolean }>()
const emit = defineEmits<{ apply: [result: ContestResult], challenge: [result: ContestResult], answer: [result: ContestResult] }>()

const { t } = useT()
const { dateTime } = useDates()
// Past the window's end the route refuses with the reason, so the time is read only as the page draws.
const challengeable = (r: ContestResult) => props.results.mayChallenge && (r.challengeUntil ?? 0) > Date.now()
// A result set aside with none in its place can be counted again.
const recountable = (r: ContestResult) => props.mayAnswer && r.state === 'void' && props.results.state === 'declared' && !props.results.results.some(x => x.contestId === r.contestId && x.state !== 'void')
const facts = computed(() => [
  { label: t('elections.results.state'), value: t(`elections.states.${props.results.state}`) },
  { label: t('elections.results.turnout'), value: props.results.turnout ?? 0, strong: true },
  ...(props.results.eligible ? [{ label: t('elections.results.eligible'), value: props.results.eligible }] : []),
])
const motionFacts = (f: NonNullable<ContestResult['figures']>) => [
  { label: t('elections.results.for'), value: f.for, strong: true },
  { label: t('elections.results.against'), value: f.against },
  { label: t('elections.results.abstaining'), value: f.abstain },
  { label: t('elections.results.turnout'), value: props.results.turnout ?? 0 },
]
function outcome(r: ContestResult): string {
  if (r.kind === 'motion') return t(r.carried ? 'elections.results.carried' : 'elections.results.not-carried')
  return r.unfilled ? t('elections.results.unfilled', { count: r.unfilled }) : t('elections.results.filled', { count: r.seats })
}
</script>

<template>
  <div class="space-y-4">
    <FactStrip
      :facts="facts"
      framed
    />
    <PageSection
      v-for="r in results.results"
      :key="`${r.contestId}-${r.state}`"
      :title="r.title"
      :description="outcome(r)"
    >
      <template #actions>
        <UButton
          v-if="challengeable(r)"
          color="neutral"
          variant="outline"
          :label="t('elections.challenge.open')"
          @click="emit('challenge', r)"
        />
        <UButton
          v-if="mayAnswer && r.challengesOpen > 0"
          color="neutral"
          variant="outline"
          :label="t('elections.answer.open')"
          @click="emit('answer', r)"
        />
        <UButton
          v-if="recountable(r)"
          color="neutral"
          variant="outline"
          :label="t('elections.answer.recount')"
          @click="emit('answer', r)"
        />
        <UButton
          v-if="mayApply && r.subject && r.state === 'final' && r.quorate && !r.applied"
          color="neutral"
          variant="outline"
          :label="t('elections.results.apply')"
          @click="emit('apply', r)"
        />
        <StatusBadge
          :tone="r.state === 'void' ? 'danger' : r.state === 'final' ? 'success' : 'info'"
          :label="t(`elections.result-states.${r.state}`)"
        />
      </template>
      <div class="space-y-2 text-sm">
        <FactStrip
          v-if="r.figures"
          :facts="motionFacts(r.figures)"
        />
        <p v-if="!r.quorate">
          {{ t('elections.results.inquorate') }}
        </p>
        <p v-if="r.challengeUntil">
          {{ t('elections.results.challenge-until', { when: dateTime(r.challengeUntil) }) }}
        </p>
        <p
          v-if="r.challengesOpen > 0"
          class="text-warning"
        >
          {{ t('elections.results.challenges-open', { count: r.challengesOpen }) }}
        </p>
        <p v-if="r.voidReason">
          {{ t('elections.results.void', { reason: r.voidReason }) }}
        </p>
        <p v-if="showApplied && r.subject && r.state === 'final' && r.quorate">
          {{ t(r.applied ? 'elections.results.applied' : 'elections.results.not-applied', { post: r.subject.label }) }}
        </p>
        <ul
          v-if="r.elected.length"
          :aria-label="t('elections.results.elected')"
          class="space-y-1"
        >
          <li
            v-for="person in r.elected"
            :key="person.id"
            class="flex items-center gap-2 font-medium"
          >
            <UIcon
              name="i-lucide-badge-check"
              class="size-4 text-success"
            />
            {{ person.former ? t('elections.results.former-candidate') : person.ballotName }}
          </li>
        </ul>
      </div>
    </PageSection>
  </div>
</template>
