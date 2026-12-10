<!-- The builder's working area, on its page and in its layer alike: the canvas with the details of
     whatever is selected beside it (in a panel that slides over it below a laptop's width), or the
     preview, and the windows its toolbar and menus open. -->
<script setup lang="ts">
const { t } = useT()
const screen = useFormsScreen()
const { builder, form, fields, view, windows, selectedName, outcome } = screen

// Beside the canvas on a laptop; a panel that slides over it on anything narrower.
const wide = useScreenQuery('(min-width: 1280px)')
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const panel = computed({ get: () => !wide.value && builder.selected.value !== null, set: (open: boolean) => { if (!open) builder.selected.value = null } })
const unsaved = computed(() => builder.state.value === 'stale' || builder.state.value === 'failed')
</script>

<template>
  <div>
    <UAlert
      v-if="unsaved"
      class="mb-4"
      color="error"
      variant="subtle"
      icon="i-lucide-cloud-alert"
      role="alert"
      :title="t(`forms.screens.save.${builder.state.value}-title`)"
      :description="builder.failure.value ?? undefined"
      :actions="builder.state.value === 'stale' ? [{ label: t('forms.screens.save.reload'), color: 'neutral', variant: 'outline', onClick: screen.reload }] : [{ label: t('forms.screens.save.retry'), color: 'neutral', variant: 'outline', onClick: () => builder.flush() }]"
    />
    <UAlert
      v-if="outcome"
      class="mb-4"
      color="success"
      variant="subtle"
      icon="i-lucide-circle-check"
      role="status"
      :title="outcome.title"
      :description="outcome.description"
      :actions="screen.close ? [{ label: t('forms.screens.layer.back'), color: 'neutral', variant: 'outline', onClick: screen.close }] : undefined"
    />

    <div
      v-show="view === 'build'"
      class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <FormsBuilderCanvas />
      <aside
        class="hidden xl:block xl:sticky-panel xl:max-h-[calc(100dvh-10rem)] xl:self-start xl:overflow-y-auto xl:rounded-lg xl:border xl:border-default xl:bg-default xl:p-4"
        :aria-label="t('forms.screens.details.title')"
      >
        <p class="mb-3 text-xs font-medium uppercase tracking-wide text-muted">
          {{ selectedName }}
        </p>
        <FormsBuilderDetails />
      </aside>
      <USlideover
        v-if="mounted && !wide"
        v-model:open="panel"
        :title="selectedName"
      >
        <template #body>
          <FormsBuilderDetails />
        </template>
      </USlideover>
    </div>
    <FormsBuilderPreview v-if="view === 'preview'" />

    <FormsPublishDialog
      v-model:open="windows.publishing"
      :form-id="form.id"
      :first="form.liveVersion === null && !fields"
      :place="screen.place.value"
      :anonymous="form.anonymous"
      @published="screen.published"
      @settings="windows.settings = true"
      @go="screen.goTo"
    />
    <FormsJsonDialog
      v-model:open="windows.json"
      :form-id="form.id"
      :slug="form.slug"
    />
    <FormsTemplateDialog
      v-model:open="windows.templating"
      :form-id="form.id"
      :title="form.title"
    />
    <FormsLinkDialog
      v-model:open="windows.sharing"
      :form-id="form.id"
      :anonymous="form.anonymous"
      @saved="screen.changed()"
    />
    <FormsStagesDialog
      v-model:open="windows.stages"
      v-model:tab="screen.stagesTab.value"
      :reviewers="screen.data().reviewers"
    />
    <FormsSettingsDialog
      v-model:open="windows.settings"
      :form="form"
      @saved="screen.changed()"
    />
  </div>
</template>
