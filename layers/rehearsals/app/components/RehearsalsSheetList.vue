<!-- The call sheets a schedule has issued, newest first, each opening its printable sheet (P6). -->
<script setup lang="ts">
import type { SeenSchedule } from '../../server/schedule-view'

defineProps<{ productionId: string, sheets: SeenSchedule['sheets'] }>()
const { t } = useT()
const { range, dateTime } = useDates()
</script>

<template>
  <div class="space-y-2">
    <h3 class="text-sm font-semibold">
      {{ t('rehearsals.print.list') }}
    </h3>
    <RecordList :label="t('rehearsals.print.list')">
      <RecordListItem
        v-for="s in sheets"
        :key="s.number"
        icon="i-lucide-printer"
        :to="`/members/productions/rehearsal-sheets/${encodeURIComponent(productionId)}/${s.number}`"
        :name="t('rehearsals.print.list-item', { number: s.number, range: range(s.coversFrom, s.coversTo) })"
        :description="t('rehearsals.print.issued', { when: dateTime(s.issuedAt) })"
      />
    </RecordList>
  </div>
</template>
