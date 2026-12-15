<!-- Attendance after the call (P7; rules A3, A4): each person called with Present, Late, Absent or
     Excused, saved as it is chosen; unmarked people stay unmarked until "Mark the rest present". -->
<script setup lang="ts">
import { ATTENDANCE } from '../../shared/states'
import type { SeenCall } from '../../server/schedule-view'

const props = defineProps<{ call: SeenCall, nameOf: (accountId: string) => string }>()
const emit = defineEmits<{ marked: [] }>()
const { t } = useT()
const { busy, mark, restPresent } = useRehearsalsAttendance(() => props.call, () => emit('marked'))
const unmarked = computed(() => props.call.people.filter(p => !p.attendance).length)
</script>

<template>
  <section
    class="space-y-3 rounded-lg border border-default p-3"
    :aria-label="t('rehearsals.attendance.title')"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">
        {{ t('rehearsals.attendance.title') }}
      </h3>
      <UButton
        v-if="unmarked"
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-check-check"
        :label="t('rehearsals.attendance.rest-present', { count: unmarked })"
        :loading="busy"
        @click="restPresent"
      />
    </div>
    <ul class="space-y-2">
      <li
        v-for="p in call.people"
        :key="p.accountId"
        class="flex flex-wrap items-center justify-between gap-2"
      >
        <span class="text-sm">{{ nameOf(p.accountId) }}</span>
        <UFieldGroup
          size="sm"
          role="group"
          :aria-label="t('rehearsals.attendance.for', { name: nameOf(p.accountId) })"
        >
          <UButton
            v-for="a in ATTENDANCE"
            :key="a"
            :label="t(`rehearsals.attendance.${a}`)"
            :color="p.attendance === a ? 'primary' : 'neutral'"
            :variant="p.attendance === a ? 'solid' : 'outline'"
            :aria-pressed="p.attendance === a"
            :disabled="busy"
            @click="mark(p.accountId, a)"
          />
        </UFieldGroup>
      </li>
    </ul>
  </section>
</template>
