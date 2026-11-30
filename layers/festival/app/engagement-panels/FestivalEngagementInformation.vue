<!-- FE-26: the festival on a festival act's engagement page, for the act's contacts and for staff:
     the festival's days, the act's own slots, the visitor information, the map and the public timetable. -->
<script setup lang="ts">
import type { EngagementInformation } from '../../shared/information'

const props = defineProps<{ data: EngagementInformation | null }>()
const { t } = useT()
const { dayNamed, time } = useDates()
const days = computed(() => (props.data?.days ?? []).map(d => d.label ? t('festival.information.day', { day: dayNamed(d.operatingDay), label: d.label }) : dayNamed(d.operatingDay)).join(', '))
</script>

<template>
  <div
    v-if="data"
    class="space-y-4"
  >
    <FactStrip
      :facts="[
        { label: t('festival.information.festival'), value: data.name },
        { label: t('festival.information.days'), value: days || t('festival.information.no-days') },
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
