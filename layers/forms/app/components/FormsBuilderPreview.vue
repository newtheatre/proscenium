<!-- Preview: the draft filled in as somebody answering would see it, on a phone's width or a
     laptop's, keeping nothing. -->
<script setup lang="ts">
const { t } = useT()
const screen = useFormsScreen()
const { builder, preview } = screen
const fill = useTemplateRef<{ restart: () => void }>('fill')
const widths = computed(() => [{ value: 'phone' as const, label: t('forms.screens.preview.phone'), icon: 'i-lucide-smartphone' }, { value: 'desktop' as const, label: t('forms.screens.preview.desktop'), icon: 'i-lucide-monitor' }])
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-center gap-2">
      <UToggleGroup
        :model-value="preview.width"
        :items="widths"
        attached
        size="sm"
        color="neutral"
        variant="outline"
        active-color="neutral"
        active-variant="solid"
        :aria-label="t('forms.screens.preview.width')"
        @update:model-value="$event && (preview.width = $event as 'phone' | 'desktop')"
      />
      <USwitch
        v-if="screen.asksWho()"
        v-model="preview.guest"
        size="sm"
        :label="t('forms.screens.preview.signed-out')"
      />
      <UButton
        :label="t('forms.screens.preview.restart')"
        icon="i-lucide-rotate-ccw"
        size="sm"
        color="neutral"
        variant="ghost"
        @click="fill?.restart()"
      />
    </div>
    <p class="text-center text-sm text-muted">
      {{ t('forms.screens.preview.help') }}
    </p>
    <div
      class="@container mx-auto rounded-xl border border-default bg-default p-6 shadow-sm"
      :class="preview.width === 'phone' ? 'max-w-sm' : 'max-w-2xl'"
    >
      <FormsFill
        ref="fill"
        v-model="preview.answers"
        :definition="builder.definition.value"
        :context="{ today: screen.data().today ?? '2000-01-01', guest: screen.asksWho() && preview.guest }"
      >
        <template #ended>
          <UButton
            class="mt-2"
            :label="t('forms.screens.preview.restart')"
            icon="i-lucide-rotate-ccw"
            color="neutral"
            variant="subtle"
            @click="fill?.restart()"
          />
        </template>
      </FormsFill>
    </div>
  </div>
</template>
