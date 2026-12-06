<!-- FE-26, FE-39: the festival on a festival act's engagement page, for the act's contacts and for staff:
     the act's own slots, the visitor information, the map and the public timetable, which has the festival's days. -->
<script setup lang="ts">
import type { EngagementInformation } from '../../shared/information'

defineProps<{ data: EngagementInformation | null }>()
const { t } = useT()
const { dayNamed, time } = useDates()
</script>

<template>
  <div
    v-if="data"
    class="space-y-4"
  >
    <FactStrip
      :facts="[
        { label: t('festival.information.festival'), value: data.name },
      ]"
    />
    <RecordList
      v-if="data.slots.length"
      :label="t('festival.information.slots')"
    >
      <RecordListItem
        v-for="s in data.slots"
        :key="s.id"
        :name="t('festival.information.slot', { day: dayNamed(s.startsAt), from: time(s.startsAt), to: time(s.endsAt) })"
        :description="s.space"
        :muted="s.cancelled"
      >
        <StatusBadge
          v-if="s.cancelled"
          tone="neutral"
          :label="t('festival.information.cancelled')"
        />
      </RecordListItem>
    </RecordList>
    <EmptyState
      v-else
      :title="t('festival.information.no-slots')"
      :description="t('festival.information.no-slots-description')"
      icon="i-lucide-calendar-clock"
    />
    <MarkdownText
      v-if="data.info"
      :text="data.info"
    />
    <FestivalMapImage
      v-if="data.map"
      :map="data.map"
    />
    <UButton
      v-if="data.announced"
      :to="`/festival/${data.slug}`"
      :label="t('festival.information.timetable')"
      icon="i-lucide-calendar-days"
      color="neutral"
      variant="outline"
    />
  </div>
</template>
