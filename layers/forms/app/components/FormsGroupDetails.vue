<!-- A repeating group's details: its label, how many times it may be answered, when it shows, its export name. -->
<script setup lang="ts">
import type { Group } from '../../shared/engine'

defineProps<{ group: Group }>()
const { t } = useT()
const { before, edit } = useFormsDetails()
const set = <K extends keyof Group>(key: K, value: Group[K], typing = true) => edit<Group>((g) => { g[key] = value }, typing ? key : undefined)
</script>

<template>
  <UFormField :label="t('forms.screens.details.group-label')">
    <UInput
      :model-value="group.label"
      @update:model-value="set('label', formsText($event))"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.details.help')"
    :hint="t('forms.screens.details.optional')"
  >
    <UInput
      :model-value="group.help ?? ''"
      @update:model-value="set('help', formsText($event) || undefined)"
    />
  </UFormField>
  <div class="grid grid-cols-2 gap-3">
    <UFormField :label="t('forms.screens.details.group-min')">
      <FieldNumber
        class="w-full"
        :model-value="group.min ?? 0"
        :min="0"
        @update:model-value="set('min', $event ?? 0)"
      />
    </UFormField>
    <UFormField
      :label="t('forms.screens.details.group-max')"
      :hint="t('forms.screens.details.optional')"
    >
      <FieldNumber
        class="w-full"
        :model-value="group.max ?? null"
        :min="1"
        @update:model-value="set('max', $event ?? undefined)"
      />
    </UFormField>
  </div>
  <FormsShownWhenField
    :condition="group.visibleWhen"
    :questions="before"
    @change="set('visibleWhen', $event, false)"
  />
  <UFormField
    :label="t('forms.screens.details.key')"
    :help="t('forms.screens.details.key-help')"
  >
    <UInput
      :model-value="group.key"
      class="font-mono"
      @update:model-value="set('key', formsKeyText($event))"
    />
  </UFormField>
</template>
