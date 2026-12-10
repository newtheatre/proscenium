<!-- The inside of the responses layer: a bar with the form's name, the place it is read for, Open in
     Forms and Close; a toolbar choosing this place's responses or every place's, with the filters and
     Export; then the same table as the responses page, which scrolls on its own. -->
<script setup lang="ts">
const props = defineProps<{ formId: string, title: string, place?: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useT()
const screen = useFormsResponsesScreen(() => props.formId, { local: true, place: props.place })
const { data, place: read, scope, exportUrl } = screen
const name = computed(() => data.value?.form.title ?? props.title)
const heading = computed(() => t('forms.screens.responses-layer.title', { name: name.value }))
const scopes = computed(() => [
  { label: t('forms.screens.responses-layer.here'), value: 'here' },
  { label: t('forms.screens.responses-layer.everywhere'), value: 'everywhere' },
])
</script>

<template>
  <FormsLayerBar
    :title="heading"
    @close="emit('close')"
  >
    <template #status>
      <FormsPlaceBadges :places="read ? [read] : []" />
    </template>
    <template #primary>
      <UButton
        icon="i-lucide-square-arrow-out-up-right"
        :label="t('forms.screens.layer.open-in-forms')"
        color="neutral"
        variant="ghost"
        class="max-sm:hidden"
        :to="`/console/forms/${encodeURIComponent(formId)}/responses`"
      />
    </template>
  </FormsLayerBar>
  <div class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default px-4 py-2 sm:px-6">
    <UTabs
      v-if="read?.elsewhere"
      v-model="scope"
      :items="scopes"
      :content="false"
      variant="pill"
      size="sm"
      :aria-label="t('forms.screens.responses-layer.scope')"
    />
    <FormsResponsesFilters />
    <div class="ms-auto flex items-center gap-3">
      <span
        v-if="data"
        class="text-sm text-muted"
      >{{ t('forms.screens.responses.count', { count: data.total }) }}</span>
      <UButton
        v-if="data?.canExport"
        :label="t('forms.screens.responses.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :to="exportUrl"
        external
        target="_blank"
      />
    </div>
  </div>
  <!-- The body scrolls on its own, so it takes focus itself for a keyboard to scroll it without a control. -->
  <div
    tabindex="0"
    role="region"
    :aria-label="heading"
    class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
  >
    <FormsResponsesTable />
  </div>
</template>
