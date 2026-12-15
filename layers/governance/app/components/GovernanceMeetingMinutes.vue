<!-- Minutes (GV-23.6, GV-23.7): opened when the meeting is marked held, as a register document of its
     own. Here is the link, a draft to write up from, and, once a version waits, its sign-off. -->
<script setup lang="ts">
import type { MeetingRow, MinutesState } from '../../shared/governance'

const props = defineProps<{ meeting: MeetingRow, manage: boolean, state?: MinutesState | null }>()
const emit = defineEmits<{ signed: [] }>()
const { t } = useT()
const { confirm } = useConfirm()
const toast = useToast()
const signing = useGovernanceAct()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const to = computed(() => props.meeting.minutesDocumentId ? `/console/governance/documents/${encodeURIComponent(props.meeting.minutesDocumentId)}` : undefined)

const line = computed(() => {
  if (props.meeting.state === 'minutes_approved') return t('governance.minutes.approved')
  return props.state?.waiting ? t('governance.minutes.waiting', { number: props.state.latest ?? 1 }) : t('governance.minutes.to-write')
})

async function signOff() {
  const number = props.state?.latest
  if (!number || !props.meeting.minutesDocumentId) return
  const thing = t('governance.minutes.version-of', { number, title: props.meeting.title })
  if (!await confirm({ verb: t('governance.document-actions.sign-off'), thing, consequence: t('governance.minutes.sign-off-consequence'), tone: 'primary' })) return
  const done = await signing.act(`/api/governance/documents/${encodeURIComponent(props.meeting.minutesDocumentId)}/sign-off`, { method: 'POST', body: { kind: 'approved', number } })
  if (!done) return
  toast.add({ title: t('governance.minutes.signed'), color: 'success' })
  emit('signed')
}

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
    <RefusalNotice :refusal="refusal ?? signing.refusal.value" />
    <EmptyState
      v-if="!to"
      icon="i-lucide-file-pen"
      :title="t(meeting.state === 'cancelled' ? 'governance.minutes.cancelled' : 'governance.minutes.not-yet')"
      :description="meeting.state === 'cancelled' ? undefined : t('governance.minutes.not-yet-help')"
    />
    <template v-else>
      <UAlert
        v-if="state?.waiting && meeting.state !== 'minutes_approved'"
        color="warning"
        variant="subtle"
        icon="i-lucide-hourglass"
        :title="t('governance.minutes.waiting-title')"
        :description="line"
      />
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ line }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="state?.maySignOff"
          icon="i-lucide-signature"
          :label="t('governance.minutes.sign-off')"
          loading-auto
          @click="signOff"
        />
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
