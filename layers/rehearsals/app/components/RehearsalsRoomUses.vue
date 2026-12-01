<!-- One day of the planner's room uses (P1; RH-15): what else is in a room the production rehearses
     in, by room and time, with what it is where the reader may see that, else "Busy". -->
<script setup lang="ts">
import type { RoomUse } from '../../shared/room-uses'

defineProps<{ uses: RoomUse[] }>()
const { t } = useT()
const { time } = useDates()
const line = (u: RoomUse) => t('rehearsals.room-uses.use', { room: u.room, from: time(u.from), until: time(u.to), what: u.label ?? t('rehearsals.room-uses.busy') })
</script>

<template>
  <ul
    v-if="uses.length"
    class="mb-1 space-y-0.5 text-xs text-muted"
    :aria-label="t('rehearsals.room-uses.label')"
  >
    <li
      v-for="u in uses"
      :key="`${u.bookableId}:${u.from}:${u.kind}`"
      class="flex items-start gap-1"
    >
      <UIcon
        name="i-lucide-door-closed"
        class="mt-0.5 size-3 shrink-0"
        aria-hidden="true"
      />
      <span>{{ line(u) }}</span>
    </li>
  </ul>
</template>
