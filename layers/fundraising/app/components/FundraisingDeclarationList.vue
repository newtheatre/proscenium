<!-- Gift Aid declarations as rows: who made it, its kind, the day and postcode; an ended one says when. -->
<script setup lang="ts">
export interface DeclarationLine { id: string, title: string | null, firstName: string, lastName: string, postcode: string | null, overseas: number, kind: 'single' | 'enduring', madeOn: string, method: string, endsOn: string | null, endReason: string | null }

defineProps<{ declarations: DeclarationLine[], label: string, flush?: boolean }>()
const { t } = useT()
const { day } = useDates()
const name = (d: DeclarationLine) => [d.title, d.firstName, d.lastName].filter(Boolean).join(' ')
const line = (d: DeclarationLine) => [t(`fundraising.declaration.kinds.${d.kind}`), day(d.madeOn), d.overseas ? t('fundraising.declaration.overseas') : d.postcode].filter(Boolean).join(' · ')
</script>

<template>
  <RecordList
    :label="label"
    :flush="flush"
  >
    <RecordListItem
      v-for="d in declarations"
      :key="d.id"
      :to="`/console/fundraising/gift-aid/declarations/${d.id}`"
      icon="i-lucide-file-signature"
      :name="name(d)"
      :description="line(d)"
    >
      <StatusBadge
        v-if="d.endsOn"
        tone="neutral"
        :label="t('fundraising.declaration.ended-on', { date: day(d.endsOn) })"
      />
      <StatusBadge
        v-else-if="d.kind === 'enduring'"
        tone="success"
        :label="t('fundraising.declaration.in-force')"
      />
    </RecordListItem>
  </RecordList>
</template>
