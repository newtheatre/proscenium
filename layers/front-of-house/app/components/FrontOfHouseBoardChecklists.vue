<!-- Tonight's checklists on the board (FH-25): one large button each, with how far it has got and
     its problems in the warning colour. -->
<script setup lang="ts">
export interface BoardChecklist { checklistId: string, name: string, moment: string, runId: string | null, state: string, entered: number, required: number, exceptions: number }

defineProps<{ performanceId: string, checklists: BoardChecklist[] }>()
const { t } = useT()
const line = (c: BoardChecklist) => c.state.startsWith('complete')
  ? t('core.states.completed')
  : c.exceptions
    ? t('front-of-house.live.done-problems', { done: c.entered - c.exceptions, total: c.required, problems: c.exceptions })
    : t('front-of-house.live.done-of', { done: c.entered, total: c.required })
</script>

<template>
  <section aria-labelledby="fh-board-checklists">
    <h2
      id="fh-board-checklists"
      class="mb-3 text-sm font-semibold text-muted"
    >
      {{ t('front-of-house.live.checklists') }}
    </h2>
    <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <li
        v-for="c in checklists"
        :key="c.checklistId"
      >
        <UButton
          :to="`/live/front-of-house/${encodeURIComponent(performanceId)}/checklists/${encodeURIComponent(c.checklistId)}`"
          :icon="c.state.startsWith('complete') ? 'i-lucide-circle-check' : 'i-lucide-list-checks'"
          color="neutral"
          variant="outline"
          size="xl"
          block
          class="min-h-20 justify-start"
        >
          <span class="flex flex-col text-start">
            <span class="font-semibold">{{ c.name }}</span>
            <span :class="c.exceptions ? 'text-warning' : ''">{{ line(c) }}</span>
          </span>
        </UButton>
      </li>
    </ul>
  </section>
</template>
