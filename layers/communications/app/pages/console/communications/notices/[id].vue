<!-- S2 for a notice: an editor while it is a draft, then a record with its content and results. -->
<script setup lang="ts">
import type { CampaignView } from '../../../../../shared/views'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<CampaignView>(() => `/api/communications/campaigns/${id.value}`, { key: `communications:campaign:${id.value}` })
const trail = computed(() => [{ label: t('communications.navigation.notices.label'), to: '/console/communications/notices' }])
const audience = computed(() => {
  const c = data.value
  return c ? [c.source.label ? t(c.source.label) : null, c.about?.title].filter(Boolean).join(' · ') : ''
})
const sending = ref(false)
const toast = useToast()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
async function remove() {
  const c = data.value!
  if (!(await confirm({ verb: t('communications.editor.delete-verb'), thing: c.name, consequence: t('communications.editor.delete-consequence'), button: t('communications.editor.delete') }))) return
  try {
    await $api(`/api/communications/campaigns/${c.id}`, { method: 'DELETE', body: {} })
    toast.add({ title: t('communications.editor.deleted', { name: c.name }), color: 'success' })
    await navigateTo('/console/communications/notices')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
async function sent() {
  await refresh()
  const c = data.value
  toast.add({ title: c?.state === 'scheduled' && (c.scheduledFor ?? 0) > Date.now() ? t('communications.send.scheduled', { when: dateTime(c.scheduledFor!) }) : t('communications.send.going'), color: 'success' })
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageFrame
      v-if="data && data.state === 'draft'"
      :title="data.name"
      :description="audience"
      :trail="trail"
      width="full"
      long-title
    >
      <template #status>
        <StatusBadge
          :label="t('communications.notices.state.draft')"
          tone="neutral"
        />
      </template>
      <CommunicationsNoticeEditor
        v-if="data.canSend"
        :campaign="data"
        @send="sending = true"
        @saved="refresh()"
        @remove="remove"
      />
      <CommunicationsNoticeContent
        v-else
        :campaign-id="data.id"
      />
      <CommunicationsSendNotice
        v-if="data.canSend"
        v-model:open="sending"
        :campaign="data"
        @sent="sent"
      />
    </PageFrame>
    <CommunicationsNoticeRecord
      v-else-if="data"
      :campaign="data"
      :trail="trail"
      :audience="audience"
      @changed="refresh()"
    />
  </DataBoundary>
</template>
