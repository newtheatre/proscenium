<!-- The Moves tab of the Stages window: each move as a flat row, with its wording, where it goes from
     and to and who makes it; an automatic move's condition, a decision's reason, and what happens next. -->
<script setup lang="ts">
import { MOVERS, questionsOf } from '../../shared/engine'
import type { Condition, Mover } from '../../shared/engine'

const { t } = useT()
const { builder, flow, addMove, setMove, removeMove, decides, stageItems, problemsAt } = useFormsWorkflow()
// The system's own moves sit with marking (FB-514), so only somebody who may mark is offered them.
const movers = computed(() => MOVERS.filter(m => m !== 'system' || builder.canMark).map(value => ({ value, label: t(`forms.screens.stages.who.${value}`) })))
const whenQuestions = computed(() => [
  ...questionsOf(builder.definition.value).filter(q => !q.group).map(q => q.question),
  ...(builder.definition.value.marking ? formsMarkingQuestions() : []),
])
const setWhen = (key: string, when: Condition | undefined) => setMove(key, { when: formsMarkingFromEditor(when) ?? { all: [] } }, `move-when:${key}`)
</script>

<template>
  <div
    v-if="flow"
    class="space-y-3"
  >
    <p class="text-sm text-muted">
      {{ t('forms.screens.stages.moves-help') }}
    </p>
    <div
      v-if="flow.transitions.length"
      class="hidden gap-2 text-xs font-medium text-muted lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto]"
      aria-hidden="true"
    >
      <span>{{ t('forms.screens.stages.move-label') }}</span>
      <span>{{ t('forms.screens.stages.col-from') }}</span>
      <span>{{ t('forms.screens.stages.col-to') }}</span>
      <span>{{ t('forms.screens.stages.col-who') }}</span>
      <span class="w-7" />
    </div>
    <ol
      v-if="flow.transitions.length"
      class="divide-y divide-default"
    >
      <li
        v-for="(move, i) in flow.transitions"
        :key="move.key"
        class="space-y-1 py-3"
      >
        <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto]">
          <UInput
            :model-value="move.label"
            :placeholder="t('forms.screens.stages.move-label')"
            :aria-label="t('forms.screens.stages.move-label-n', { n: i + 1 })"
            @update:model-value="setMove(move.key, { label: String($event) }, `move-label:${move.key}`)"
          />
          <USelect
            :model-value="move.from"
            :items="stageItems"
            :aria-label="t('forms.screens.stages.from-n', { n: i + 1 })"
            @update:model-value="setMove(move.key, { from: String($event) })"
          />
          <USelect
            :model-value="move.to"
            :items="stageItems"
            :aria-label="t('forms.screens.stages.to-n', { n: i + 1 })"
            @update:model-value="setMove(move.key, { to: String($event) })"
          />
          <USelect
            :model-value="move.who"
            :items="movers"
            :aria-label="t('forms.screens.stages.who-n', { n: i + 1 })"
            @update:model-value="setMove(move.key, { who: $event as Mover })"
          />
          <IconButton
            icon="i-lucide-x"
            size="sm"
            :label="t('forms.screens.stages.remove-move', { n: i + 1 })"
            @click="removeMove(move.key)"
          />
        </div>
        <UFormField
          v-if="move.who === 'system'"
          :label="t('forms.screens.stages.when')"
          :help="t('forms.screens.stages.when-help')"
        >
          <FormsConditionEditor
            :model-value="formsMarkingToEditor(move.when)"
            :questions="whenQuestions"
            @update:model-value="setWhen(move.key, $event)"
          />
        </UFormField>
        <UCheckbox
          v-if="decides(move)"
          :model-value="!!move.needsReason"
          :label="t('forms.screens.stages.needs-reason')"
          @update:model-value="setMove(move.key, { needsReason: $event === true })"
        />
        <FormsMoveActions
          :move="move"
          :n="i + 1"
          @change="setMove(move.key, { actions: $event })"
        />
        <p
          v-for="p in problemsAt(`move:${move.key}`)"
          :key="p.code"
          class="text-sm"
          :class="p.level === 'error' ? 'text-error' : 'text-warning'"
        >
          {{ t(`forms.problems.${p.code}`, p.params ?? {}) }}
        </p>
      </li>
    </ol>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('forms.screens.stages.no-moves') }}
    </p>
    <UButton
      :label="t('forms.screens.stages.add-move')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="sm"
      @click="addMove"
    />
  </div>
</template>
