<!-- One performance on a festival's list or now and next: its times, title linking to its page, where
     it is and its category (a line of its own on a phone), struck through with "Cancelled" when it is, and the star when offered. -->
<script setup lang="ts">
import type { TimetableEntry } from '../../shared/timetable'

const props = defineProps<{ entry: TimetableEntry, to: string, where?: string, starred?: boolean | null }>()
defineEmits<{ star: [] }>()
const { t } = useT()
const { time } = useDates()
const when = computed(() => props.entry.dropIn
  ? t('festival.public.open', { from: time(props.entry.startsAt), until: time(props.entry.endsAt) })
  : t('festival.public.span', { from: time(props.entry.startsAt), until: time(props.entry.endsAt) }))
</script>

<template>
  <div class="flex items-center gap-2">
    <FestivalStar
      v-if="starred !== undefined && starred !== null"
      :starred="starred"
      :title="entry.title"
      @toggle="$emit('star')"
    />
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span class="w-28 shrink-0 text-sm tabular-nums text-muted">{{ when }}</span>
      <NuxtLink
        :to="to"
        class="font-medium hover:underline"
        :class="entry.cancelled && 'line-through'"
      >
        {{ entry.title }}
      </NuxtLink>
      <UBadge
        v-if="entry.cancelled"
        color="error"
        variant="subtle"
        :label="t('festival.public.cancelled')"
      />
      <span class="basis-full text-sm text-muted sm:basis-auto">{{ [where ?? entry.space, entry.category].filter(Boolean).join(' · ') }}</span>
    </div>
  </div>
</template>
