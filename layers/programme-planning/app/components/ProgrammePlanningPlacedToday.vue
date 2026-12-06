<!-- "Placed on this day" (PP-04, PP-12): the day's placements and pencils of this plan, each with what it
     says and, for whoever may change the plan, its actions. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Placed } from '../composables/usePlacedToday'

defineProps<{ placed: Placed[], words: (p: Placed) => string, actions: (p: Placed) => DropdownMenuItem[] }>()
const { t } = useT()
</script>

<template>
  <PageSection :title="t('programme-planning.placement.today')">
    <RecordList
      :label="t('programme-planning.placement.today')"
      flush
    >
      <RecordListItem
        v-for="p in placed"
        :key="p.item.record.id"
        :icon="p.hard ? 'i-lucide-octagon-x' : p.pencil ? 'i-lucide-pencil' : 'i-lucide-calendar'"
        :name="p.title"
        :description="words(p)"
      >
        <RowActions
          v-if="actions(p).length"
          :items="actions(p)"
          :label="t('programme-planning.placement.actions', { title: p.title })"
        />
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
