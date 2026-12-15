<!-- The Stages tab of the Stages window: each stage as a flat row, with its name, what it means, what
     the sender is told and, for a stage that considers, its review. Dragged or moved up and down. -->
<script setup lang="ts">
import { DragDropProvider } from '@dnd-kit/vue'
import { STAGE_KINDS } from '../../shared/engine'
import type { StageKind } from '../../shared/engine'

defineProps<{ roles: { id: string, name: string }[], people: Record<string, string> }>()
const emit = defineEmits<{ named: [id: string, name: string] }>()
const { t } = useT()
const { flow, addStage, setStage, removeStage, shiftStage, problemsAt } = useFormsWorkflow()
const kinds = computed(() => STAGE_KINDS.map(value => ({ value, label: t(`forms.screens.stages.kind.${value}`) })))
function dropStage(event: { canceled: boolean, operation: { source: unknown } }) {
  if (event.canceled) return
  const { initialIndex, index } = event.operation.source as { initialIndex?: number, index?: number }
  if (initialIndex === undefined || index === undefined || initialIndex === index) return
  shiftStage(initialIndex, index - initialIndex)
}
</script>

<template>
  <div
    v-if="flow"
    class="space-y-3"
  >
    <p class="text-sm text-muted">
      {{ t('forms.screens.stages.stages-help') }}
    </p>
    <!-- Headings for the columns on a laptop; each field also carries its own name. -->
    <div
      class="hidden gap-2 text-xs font-medium text-muted sm:grid sm:grid-cols-[auto_minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,2fr)_auto]"
      aria-hidden="true"
    >
      <span class="w-4" />
      <span>{{ t('forms.screens.stages.name') }}</span>
      <span>{{ t('forms.screens.stages.col-kind') }}</span>
      <span>{{ t('forms.screens.stages.col-status') }}</span>
      <span class="w-21" />
    </div>
    <DragDropProvider @drag-end="dropStage">
      <ol class="divide-y divide-default">
        <FormsSortableItem
          v-for="(stage, i) in flow.stages"
          :id="stage.key"
          :key="stage.key"
          :index="i"
          class="space-y-1 bg-default py-3"
        >
          <div class="grid gap-2 sm:grid-cols-[auto_minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,2fr)_auto]">
            <span
              data-drag-handle
              class="hidden cursor-grab touch-none items-center text-dimmed hover:text-default sm:flex"
              :title="t('forms.screens.builder.drag')"
            >
              <UIcon
                name="i-lucide-grip-vertical"
                class="block"
              />
            </span>
            <UInput
              :model-value="stage.name"
              :placeholder="t('forms.screens.stages.name')"
              :aria-label="t('forms.screens.stages.name-n', { n: i + 1 })"
              @update:model-value="setStage(stage.key, { name: String($event) }, `stage-name:${stage.key}`)"
            />
            <USelect
              :model-value="stage.kind"
              :items="kinds"
              :aria-label="t('forms.screens.stages.kind-n', { n: i + 1 })"
              @update:model-value="setStage(stage.key, { kind: $event as StageKind })"
            />
            <UInput
              :model-value="stage.status ?? ''"
              :placeholder="t('forms.screens.stages.status', { name: stage.name.trim() || t('forms.screens.stages.stage-n', { n: i + 1 }) })"
              :aria-label="t('forms.screens.stages.status-n', { n: i + 1 })"
              @update:model-value="setStage(stage.key, { status: String($event) }, `stage-status:${stage.key}`)"
            />
            <div class="flex items-center">
              <IconButton
                icon="i-lucide-arrow-up"
                size="sm"
                :label="t('forms.screens.builder.move-up')"
                :disabled="i === 0"
                @click="shiftStage(i, -1)"
              />
              <IconButton
                icon="i-lucide-arrow-down"
                size="sm"
                :label="t('forms.screens.builder.move-down')"
                :disabled="i === flow.stages.length - 1"
                @click="shiftStage(i, 1)"
              />
              <IconButton
                icon="i-lucide-x"
                size="sm"
                :label="t('forms.screens.stages.remove-stage', { n: i + 1 })"
                @click="removeStage(stage.key)"
              />
            </div>
          </div>
          <p
            v-if="i === 0"
            class="text-sm text-muted"
          >
            {{ t('forms.screens.stages.first') }}
          </p>
          <FormsStageReview
            v-if="stage.kind === 'in_review'"
            :stage="stage"
            :n="i + 1"
            :roles="roles"
            :people="people"
            @change="(review, merge) => setStage(stage.key, { review }, merge)"
            @named="(id, name) => emit('named', id, name)"
          />
          <p
            v-for="p in problemsAt(`stage:${stage.key}`)"
            :key="p.code"
            class="text-sm"
            :class="p.level === 'error' ? 'text-error' : 'text-warning'"
          >
            {{ t(`forms.problems.${p.code}`) }}
          </p>
        </FormsSortableItem>
      </ol>
    </DragDropProvider>
    <UButton
      :label="t('forms.screens.stages.add-stage')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="sm"
      @click="addStage"
    />
  </div>
</template>
