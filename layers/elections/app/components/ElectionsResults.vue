<!-- The declared results (screens 9 and 14e): for each contest who was elected, any unfilled seats,
     whether a motion was carried, the turnout, and (console) whether a final result has started its post's terms. -->
<script setup lang="ts">
import type { ContestResult, Results } from '../../shared/views'

const props = defineProps<{ results: Results, /** Console only: whether each post's terms have started. */ showApplied?: boolean, mayApply?: boolean }>()
const emit = defineEmits<{ apply: [result: ContestResult] }>()

const { t } = useT()
const facts = computed(() => [
  { label: t('elections.results.state'), value: t(`elections.states.${props.results.state}`) },
  { label: t('elections.results.turnout'), value: props.results.turnout ?? 0, strong: true },
  ...(props.results.eligible ? [{ label: t('elections.results.eligible'), value: props.results.eligible }] : []),
])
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
        <p v-if="!r.quorate">
          {{ t('elections.results.inquorate') }}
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
