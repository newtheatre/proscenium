<!-- An ending's details: its title, its message, and whether reaching it sends the response. -->
<script setup lang="ts">
import type { Ending } from '../../shared/engine'

const props = defineProps<{ ending: Ending }>()
const { t } = useT()
const { builder, def } = useFormsDetails()
function editEnding(fn: (e: Ending) => void, field: string) {
  const next = JSON.parse(JSON.stringify(def.value)) as typeof def.value
  const target = next.endings?.find(e => e.id === props.ending.id)
  if (!target) return
  fn(target)
  builder.apply(next, `${props.ending.id}:${field}`)
}
</script>

<template>
  <UFormField :label="t('forms.screens.endings.title-label')">
    <UInput
      :model-value="ending.title"
      @update:model-value="editEnding((e) => { e.title = formsText($event) }, 'title')"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.endings.message')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="ending.message ?? ''"
      :rows="3"
      autoresize
      @update:model-value="editEnding((e) => { e.message = formsText($event) || undefined }, 'message')"
    />
  </UFormField>
  <USwitch
    :model-value="ending.submits"
    :label="t('forms.screens.endings.submits')"
    @update:model-value="editEnding((e) => { e.submits = $event }, 'submits')"
  />
</template>
