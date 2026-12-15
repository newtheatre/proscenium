<!-- Gifts as rows: who gave and how much, opening each gift's page; a gift not received says so. On one
     donor's own page the rows go by reference alone, since every gift is theirs. -->
<script setup lang="ts">
import type { DonationLine } from '../composables/useDonationText'

withDefaults(defineProps<{ donations: DonationLine[], label: string, byReference?: boolean }>(), { byReference: false })
const text = useDonationText()
</script>

<template>
  <RecordList :label="label">
    <RecordListItem
      v-for="d in donations"
      :key="d.id"
      :to="`/console/fundraising/donations/${d.id}`"
      icon="i-lucide-hand-heart"
      :name="byReference ? (d.reference ?? text.name(d)) : text.name(d)"
      :description="text.line(d)"
    >
      <StatusBadge
        v-if="d.state !== 'received'"
        :tone="text.state(d).tone"
        :label="text.state(d).label"
      />
    </RecordListItem>
  </RecordList>
</template>
