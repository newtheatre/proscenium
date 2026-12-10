<!-- The builder's toolbar, on its page and in its layer alike: Edit or Preview, undo and redo, the
     problems, whether the last change is saved, and what is done to the form (share, open or close
     it, and the rest in More). -->
<script setup lang="ts">
const { t } = useT()
const screen = useFormsScreen()
const { builder, form, view, windows, live, unshared, phoneBadges, more } = screen
const views = computed(() => [{ value: 'build' as const, label: t('forms.screens.builder.view-build'), icon: 'i-lucide-pencil' }, { value: 'preview' as const, label: t('forms.screens.builder.view-preview'), icon: 'i-lucide-eye' }])
const unsaved = computed(() => builder.state.value === 'stale' || builder.state.value === 'failed')
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-center gap-2">
    <UToggleGroup
      :model-value="view"
      :items="views"
      attached
      color="neutral"
      variant="outline"
      active-color="neutral"
      active-variant="solid"
      :aria-label="t('forms.screens.builder.view')"
      @update:model-value="$event && (screen.view.value = $event as 'build' | 'preview')"
    />
    <IconButton
      icon="i-lucide-undo-2"
      :label="t('forms.screens.builder.undo')"
      :disabled="!builder.canUndo.value"
      @click="builder.undo()"
    />
    <IconButton
      icon="i-lucide-redo-2"
      :label="t('forms.screens.builder.redo')"
      :disabled="!builder.canRedo.value"
      @click="builder.redo()"
    />
    <FormsBuilderProblems />
    <!-- On a phone the badges sit here, so the header keeps room for the form's name. -->
    <span class="flex flex-wrap items-center gap-1.5 sm:hidden">
      <StatusBadge
        v-for="b in phoneBadges"
        :key="b.label"
        :tone="b.tone"
        :label="b.label"
      />
    </span>
    <span
      class="ms-auto flex items-center gap-1.5 text-sm text-muted"
      aria-live="polite"
    >
      <UIcon
        :name="builder.state.value === 'saved' ? 'i-lucide-cloud-check' : unsaved ? 'i-lucide-cloud-alert' : 'i-lucide-cloud-upload'"
        :class="unsaved ? 'text-error' : ''"
      />
      <span class="max-sm:sr-only">{{ t(`forms.screens.save.${builder.state.value}`) }}</span>
    </span>
    <UButton
      v-if="live && !unshared"
      class="hidden md:inline-flex"
      :label="t('forms.screens.link.title')"
      icon="i-lucide-share-2"
      color="neutral"
      variant="outline"
      @click="windows.sharing = true"
    />
    <FormsOpenControl
      v-if="live && !unshared && form.status !== 'archived'"
      :form-id="form.id"
      :status="form.status"
      @set="screen.setStatus($event, form.status === 'live' ? 'live' : 'closed')"
      @saved="screen.changed()"
    />
    <RowActions
      :items="more"
      :label="t('forms.screens.builder.more')"
      size="md"
    />
  </div>
</template>
