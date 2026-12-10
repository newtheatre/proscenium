<!-- The inside of the builder's layer once its form has loaded: a bar with the form's name, what it is
     for, its state, Publish and Close; the toolbar; then the same workspace as the builder's page. -->
<script setup lang="ts">
import type { BuilderData } from '../composables/useFormBuilder'

const props = defineProps<{ data: BuilderData }>()
const emit = defineEmits<{ changed: [], reload: [], close: [] }>()
const { t } = useT()
const screen = useFormsBuilderScreen(() => props.data, () => emit('changed'), { layer: true, reload: () => emit('reload'), close: () => emit('close') })
const { form, badges, actions, builder } = screen
const { leave, leaving } = useFormsLayerLeave(builder, () => form.value.title)
defineExpose({ leave })
</script>

<template>
  <FormsBuilderLayerBar
    :title="form.title"
    :closing="leaving"
    @close="emit('close')"
  >
    <template #status>
      <StatusBadge
        v-for="b in badges"
        :key="b.label"
        :tone="b.tone"
        :label="b.label"
        class="max-sm:hidden"
      />
      <FormsPlaceBadges :places="data.places" />
    </template>
    <template #primary>
      <PageActions :actions="actions" />
    </template>
  </FormsBuilderLayerBar>
  <div class="shrink-0 border-b border-default px-4 py-2 sm:px-6">
    <FormsBuilderToolbar />
  </div>
  <!-- The body scrolls on its own, so it takes focus itself for a keyboard to scroll it without a control. -->
  <div
    tabindex="0"
    role="region"
    :aria-label="t('forms.screens.layer.workspace', { name: form.title })"
    class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
  >
    <FormsBuilderWorkspace />
  </div>
</template>
