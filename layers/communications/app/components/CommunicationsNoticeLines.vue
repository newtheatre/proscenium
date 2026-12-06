<!-- Notices as S4 lists them: those still to go and those sent first, cancelled ones below a divider. -->
<script setup lang="ts">
import type { NoticeLine } from '../../shared/views'

// `flush` inside a PageSection; it holds only while no divider follows, which a flush list cannot sit above.
const props = defineProps<{ notices: NoticeLine[], flush?: boolean }>()
const { t } = useT()
const { dateTime } = useDates()
const open = computed(() => props.notices.filter(n => n.state !== 'cancelled'))
const cancelled = computed(() => props.notices.filter(n => n.state === 'cancelled'))
const describe = (n: NoticeLine) => [
  t(`communications.notices.state.${n.state}`),
  n.aboutTitle,
  n.reason ? t(`communications.notices.reason.${n.reason}`) : null,
  n.state === 'sent' ? t('communications.notices.handed-count', { count: n.handed }) : dateTime(n.when),
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-4">
    <RecordList
      v-if="open.length"
      :flush="flush && !cancelled.length"
      :label="t('communications.navigation.notices.label')"
    >
      <RecordListItem
        v-for="n in open"
        :key="n.id"
        :to="`/console/communications/notices/${n.id}`"
        icon="i-lucide-megaphone"
        :name="n.name"
        :description="describe(n)"
      />
    </RecordList>
    <CollapsibleDivider
      v-if="cancelled.length"
      :label="t('communications.notices.cancelled')"
      :count="cancelled.length"
    >
      <RecordList :label="t('communications.notices.cancelled')">
        <RecordListItem
          v-for="n in cancelled"
          :key="n.id"
          :to="`/console/communications/notices/${n.id}`"
          icon="i-lucide-megaphone"
          :name="n.name"
          :description="describe(n)"
          muted
        />
      </RecordList>
    </CollapsibleDivider>
  </div>
</template>
