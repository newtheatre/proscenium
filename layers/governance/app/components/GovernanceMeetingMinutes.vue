<!-- Minutes (GV-23.6, GV-23.7): opened when the meeting is marked held, as a register document of its
     own. Its page takes the versions and the sign-off; here is the link and a draft to write up from. -->
<script setup lang="ts">
import type { MeetingRow } from '../../shared/governance'

const props = defineProps<{ meeting: MeetingRow, manage: boolean }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const to = computed(() => props.meeting.minutesDocumentId ? `/console/governance/documents/${encodeURIComponent(props.meeting.minutesDocumentId)}` : undefined)

async function download() {
  refusal.value = null
  busy.value = true
  try {
    const { markdown } = await $api<{ markdown: string }>(`/api/governance/meetings/${encodeURIComponent(props.meeting.id)}/minutes-draft`)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    link.download = `${t('governance.minutes.file-name', { title: props.meeting.title })}.md`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <PageSection :title="t('governance.minutes.heading')">
    <RefusalNotice :refusal="refusal" />
    <EmptyState
      v-if="!to"
      icon="i-lucide-file-pen"
      :title="t(meeting.state === 'cancelled' ? 'governance.minutes.cancelled' : 'governance.minutes.not-yet')"
      :description="meeting.state === 'cancelled' ? undefined : t('governance.minutes.not-yet-help')"
    />
    <template v-else>
      <p class="text-sm text-muted">
        {{ t(meeting.state === 'minutes_approved' ? 'governance.minutes.approved' : 'governance.minutes.to-write') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          :to="to"
          color="neutral"
          variant="outline"
          icon="i-lucide-file-text"
          :label="t('governance.minutes.open')"
        />
        <UButton
          v-if="manage"
          color="neutral"
          variant="outline"
          icon="i-lucide-download"
          :label="t('governance.minutes.download-draft')"
          :loading="busy"
          @click="download"
        />
      </div>
    </template>
  </PageSection>
</template>
