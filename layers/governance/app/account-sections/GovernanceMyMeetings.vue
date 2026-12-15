<!-- Governance's card on My account for someone sent an agenda: their next meeting. -->
<script setup lang="ts">
import type { MyMeeting } from '../../shared/governance'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { dateTime } = useDates()
const { data } = await useAPI<{ meetings: MyMeeting[] }>('/api/governance/meetings/mine', { key: 'governance:my-meetings' })
const next = computed(() => (data.value?.meetings ?? []).find(m => !m.past && m.state === 'agenda_sent'))
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('governance.navigation.my-meetings.label')"
    :description="next ? t('governance.my-meetings.next', { title: next.title, when: dateTime(next.startsAt) }) : t('governance.my-meetings.none-coming')"
    to="/account/meetings"
    icon="i-lucide-calendar-days"
  />
</template>
