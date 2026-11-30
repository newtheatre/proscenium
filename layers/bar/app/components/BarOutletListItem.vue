<!-- One outlet in the outlets list, current or retired, with its row actions. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

defineProps<{ name: string, description: string, items: DropdownMenuItem[] | DropdownMenuItem[][], muted?: boolean }>()
const { t } = useT()
</script>

<template>
  <RecordListItem
    :name="name"
    :description="description"
    :muted="muted"
  >
    <RowActions
      :label="t('bar.screens.outlets.actions', { name })"
      :items="items"
    />
  </RecordListItem>
</template>
