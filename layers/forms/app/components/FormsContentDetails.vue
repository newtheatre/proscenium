<!-- A block of text's details: its words and when it shows. -->
<script setup lang="ts">
import type { Content } from '../../shared/engine'

defineProps<{ content: Content }>()
const { t } = useT()
const { before, edit } = useFormsDetails()
</script>

<template>
  <UFormField
    :label="t('forms.screens.details.content')"
    :help="t('forms.screens.details.content-help')"
  >
    <UTextarea
      :model-value="content.text"
      :rows="5"
      autoresize
      @update:model-value="edit<Content>((c) => { c.text = formsText($event) }, 'text')"
    />
  </UFormField>
  <FormsShownWhenField
    :condition="content.visibleWhen"
    :questions="before"
    @change="edit<Content>((c) => { c.visibleWhen = $event })"
  />
</template>
