<!-- Last scans at the live door: the few results before this one, each with its time and who it was. -->
<script setup lang="ts">
import type { DoorShown, DoorTone } from '../composables/useBoxOfficeDoorWords'

defineProps<{ recent: DoorShown[] }>()
const { t } = useT()
const { time } = useDates()
const TEXT: Record<DoorTone, string> = { success: 'text-success', warning: 'text-warning', info: 'text-info', error: 'text-error' }
</script>

<template>
  <aside
    class="flex flex-col gap-2 lg:w-80"
    aria-labelledby="door-recent"
  >
    <h2
      id="door-recent"
      class="text-sm font-semibold text-muted"
    >
      {{ t('box-office.live-door.recent') }}
    </h2>
    <RecordList :label="t('box-office.live-door.recent')">
      <RecordListItem
        v-for="r in recent"
        :key="r.at"
        :name="r.headline"
        :description="r.who || undefined"
      >
        <template #leading>
          <UIcon
            :name="r.icon"
            :class="TEXT[r.tone]"
            class="size-5 shrink-0"
          />
        </template>
        <span class="text-sm text-muted">{{ time(r.at) }}</span>
      </RecordListItem>
    </RecordList>
  </aside>
</template>
