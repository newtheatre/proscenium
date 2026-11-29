<!-- The members' home card (core.home-card) for a committee member: the next meeting and how many
     actions are theirs. Absent while they have neither. It lives in app/home-cards, where the home finds cards. -->
<script setup lang="ts">
import type { ActionRow, MyMeeting } from '../../shared/governance'

defineProps<{ count?: number }>()
const { t } = useT()
const { dateTime } = useDates()
const { data: meetings } = await useAPI<{ meetings: MyMeeting[] }>('/api/governance/meetings/mine', { key: 'governance:my-meetings' })
const { data: actions } = await useAPI<{ actions: ActionRow[] }>('/api/governance/actions/mine', { key: 'governance:my-actions' })
const next = computed(() => (meetings.value?.meetings ?? []).find(m => !m.past && m.state === 'agenda_sent'))
const open = computed(() => actions.value?.actions.length ?? 0)
const overdue = computed(() => (actions.value?.actions ?? []).filter(a => a.overdue).length)
</script>

<template>
  <div
    v-if="count"
    class="space-y-3"
  >
    <div v-if="next">
      <p class="text-sm text-muted">
        {{ t('governance.committee-card.next') }}
      </p>
      <p class="font-medium">
        {{ next.title }}
      </p>
      <p class="text-sm text-muted">
        {{ dateTime(next.startsAt) }}
      </p>
    </div>
    <p
      v-if="open"
      class="text-sm"
    >
      {{ overdue ? t('governance.my-actions.summary-overdue', { count: open, overdue }) : t('governance.my-actions.summary', { count: open }) }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="next"
        to="/account/meetings"
        :label="t('governance.committee-card.meetings')"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
      />
      <UButton
        v-if="open"
        to="/account/actions"
        :label="t('governance.committee-card.actions')"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
      />
    </div>
  </div>
</template>
