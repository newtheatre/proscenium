<!-- One outlet in the outlets list, current or retired: the row opens its page, its actions sit beside. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

defineProps<{ to: string, name: string, description: string, items: DropdownMenuItem[] | DropdownMenuItem[][], muted?: boolean }>()
const { t } = useT()
</script>

<template>
  <RecordListItem
    :to="to"
    :name="name"
    :description="description"
    :muted="muted"
  >
    <template #trailing>
      <RowActions
        :label="t('bar.screens.outlets.actions', { name })"
        :items="items"
      />
    </template>
  </RecordListItem>
</template>
