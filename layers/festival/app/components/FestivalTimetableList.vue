<!-- A day's timetable as a list by start time, for a phone (P2): drop-in events in a collapsible
     "Open all day" group above the list, so they do not repeat at every hour. -->
<script setup lang="ts">
import type { TimetableColumn, TimetableEntry } from '../../shared/timetable'

const props = defineProps<{ entries: TimetableEntry[], columns: TimetableColumn[], showPath: (slug: string) => string, starOf?: (e: TimetableEntry) => boolean | null, filtered?: boolean }>()
const emit = defineEmits<{ star: [id: string], clear: [] }>()
const { t } = useT()
const dropIn = computed(() => props.entries.filter(e => e.dropIn))
const timed = computed(() => props.entries.filter(e => !e.dropIn))
const where = (e: TimetableEntry) => props.columns.find(c => c.id === e.column)?.label || e.space
</script>

<template>
  <div class="space-y-4">
    <UCollapsible
      v-if="dropIn.length"
      default-open
    >
      <UButton
        color="neutral"
        variant="ghost"
        trailing-icon="i-lucide-chevron-down"
        :label="t('festival.public.all-day', { count: dropIn.length })"
      />
      <template #content>
        <ul class="divide-y divide-default">
          <li
            v-for="e in dropIn"
            :key="e.id"
            class="py-2"
          >
            <FestivalEntryLine
              :entry="e"
              :to="showPath(e.productionSlug)"
              :where="where(e)"
              :starred="starOf?.(e)"
              @star="$emit('star', e.id)"
            />
          </li>
        </ul>
      </template>
    </UCollapsible>
    <ul
      v-if="timed.length"
      class="divide-y divide-default"
    >
      <li
        v-for="e in timed"
        :key="e.id"
        class="py-2"
      >
        <FestivalEntryLine
          :entry="e"
          :to="showPath(e.productionSlug)"
          :where="where(e)"
          :starred="starOf?.(e)"
          @star="$emit('star', e.id)"
        />
      </li>
    </ul>
    <EmptyState
      v-if="!entries.length"
      icon="i-lucide-calendar"
      :title="t(filtered ? 'festival.filters.none.title' : 'festival.public.empty.title')"
      :description="t(filtered ? 'festival.filters.none.description' : 'festival.public.empty.description')"
      :action="filtered ? { label: t('festival.filters.clear'), icon: 'i-lucide-x', color: 'neutral', variant: 'outline', onClick: () => emit('clear') } : undefined"
    />
  </div>
</template>
