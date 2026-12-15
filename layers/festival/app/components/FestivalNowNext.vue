<!-- What is on now and next in each column of a festival (P3, TT-5), read again every minute. -->
<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import type { NowAndNext } from '../../shared/timetable'

const props = defineProps<{ slug: string, showPath: (slug: string) => string }>()
const { t } = useT()
const { data, refresh } = await useAPI<{ at: number, columns: NowAndNext[] }>(() => `/api/festival/public/${encodeURIComponent(props.slug)}/now`, { key: `festival:now:${props.slug}` })
useIntervalFn(() => refresh(), 60_000) // not-policy: now and next moves on by the minute
const label = (c: NowAndNext['column']) => c.label || t('festival.public.other-venues')
</script>

<template>
  <div>
    <EmptyState
      v-if="data && !data.columns.length"
      icon="i-lucide-clock"
      :title="t('festival.public.now.empty.title')"
      :description="t('festival.public.now.empty.description')"
    />
    <ul
      v-else-if="data"
      class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li
        v-for="c in data.columns"
        :key="c.column.id"
        class="space-y-2 rounded-md border border-default p-3"
      >
        <h3 class="flex items-center gap-2 font-medium">
          <span
            v-if="c.column.colour"
            class="size-3 shrink-0"
            :style="{ backgroundColor: c.column.colour }"
            aria-hidden="true"
          />
          {{ label(c.column) }}
        </h3>
        <div v-if="c.now.length">
          <p class="text-xs font-medium uppercase text-muted">
            {{ t('festival.public.now.on') }}
          </p>
          <FestivalEntryLine
            v-for="e in c.now"
            :key="e.id"
            :entry="e"
            :to="showPath(e.productionSlug)"
          />
        </div>
        <div v-if="c.next.length">
          <p class="text-xs font-medium uppercase text-muted">
            {{ t('festival.public.now.next') }}
          </p>
          <FestivalEntryLine
            v-for="e in c.next"
            :key="e.id"
            :entry="e"
            :to="showPath(e.productionSlug)"
          />
        </div>
      </li>
    </ul>
  </div>
</template>
