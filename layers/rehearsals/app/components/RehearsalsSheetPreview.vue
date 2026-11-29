<!-- What issuing will do (screen P5): the calls covered, the drafts it publishes, the people told,
     and the message the first of them gets. -->
<script setup lang="ts">
import type { SheetPreview } from '../../shared/calls'

const props = defineProps<{ preview: SheetPreview }>()
const { t } = useT()
const facts = computed(() => [
  { label: t('rehearsals.sheet.preview.calls'), value: String(props.preview.calls) },
  { label: t('rehearsals.sheet.preview.drafts'), value: String(props.preview.drafts) },
  { label: t('rehearsals.sheet.preview.people'), value: String(props.preview.people) },
])
</script>

<template>
  <div
    class="space-y-3"
    role="status"
  >
    <FactStrip :facts="facts" />
    <UCard
      v-if="preview.sample"
      variant="subtle"
    >
      <template #header>
        <p class="text-sm font-medium">
          {{ t('rehearsals.sheet.preview.sample', { name: preview.sample.name, number: String(preview.number) }) }}
        </p>
      </template>
      <div class="space-y-2 text-sm whitespace-pre-line">
        <p>{{ preview.sample.intro }}</p>
        <p>{{ preview.sample.calls }}</p>
      </div>
    </UCard>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('rehearsals.sheet.preview.none') }}
    </p>
  </div>
</template>
