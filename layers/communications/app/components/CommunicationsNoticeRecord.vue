<!-- S2 once a notice leaves draft: a record with its state, who it goes to and when, its frozen
     content and its results. A scheduled notice can go back to draft; one going out can be cancelled. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { CampaignView } from '../../shared/views'

const props = defineProps<{ campaign: CampaignView, trail: { label: string, to: string }[], audience: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const c = computed(() => props.campaign)

const TONE = { 'draft': 'neutral', 'in-review': 'info', 'scheduled': 'info', 'preparing': 'warning', 'sending': 'warning', 'paused': 'warning', 'sent': 'success', 'cancelled': 'neutral' } as const
const going = computed(() => ['preparing', 'sending', 'paused'].includes(c.value.state))
const summary = computed(() => [
  { label: t('communications.record.goes-to'), value: props.audience || '-' },
  { label: t('communications.notices.reason-label'), value: c.value.reason ? t(`communications.notices.reason.${c.value.reason}`) : '-' },
  { label: t('communications.record.when'), value: c.value.finishedAt ? dateTime(c.value.finishedAt) : c.value.scheduledFor ? dateTime(c.value.scheduledFor) : '-' },
  { label: t('communications.record.recipients'), value: String(c.value.recipientsTotal) },
  { label: t('communications.record.handed'), value: String(c.value.handedCount) },
])

async function act(path: 'unschedule' | 'cancel', done: string) {
  refusal.value = null
  try {
    await $api(`/api/communications/campaigns/${c.value.id}/${path}`, { method: 'POST', body: {} })
    toast.add({ title: done, color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function cancel() {
  if (!(await confirm({ verb: t('communications.record.cancel-verb'), thing: c.value.name, consequence: t('communications.record.cancel-consequence', { count: c.value.handedCount }), button: t('communications.record.cancel') }))) return
  await act('cancel', t('communications.record.cancelled'))
}
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!c.value.canSend) return []
  if (c.value.state === 'scheduled') return [[{ label: t('communications.record.unschedule'), icon: 'i-lucide-undo-2', onSelect: () => { void act('unschedule', t('communications.record.unscheduled')) } }]]
  if (going.value) return [[{ label: t('communications.record.cancel'), icon: 'i-lucide-octagon-x', color: 'error' as const, onSelect: () => { void cancel() } }]]
  return []
})
const tabs = computed(() => [
  { id: 'overview', label: t('communications.record.tabs.overview') },
  { id: 'content', label: t('communications.record.tabs.content') },
  { id: 'results', label: t('communications.record.tabs.results') },
])

// While it is going out the page follows it, and a scheduled one from just before it is due (U5); it
// stops once the notice has gone or been cancelled. A wait longer than a timer holds is waited in parts.
const FOLLOW_MS = 5000 // not-policy: how often a notice going out is read again
const LONGEST_WAIT_MS = 2 ** 31 - 1
let timer: ReturnType<typeof setInterval> | undefined
let waiting: ReturnType<typeof setTimeout> | undefined
function follow() {
  clearInterval(timer)
  clearTimeout(waiting)
  const after = import.meta.client ? followAfter(c.value.state, c.value.scheduledFor ?? null, Date.now()) : null
  if (after === null) return
  if (after === 0) timer = setInterval(() => emit('changed'), FOLLOW_MS)
  else waiting = setTimeout(follow, Math.min(after, LONGEST_WAIT_MS))
}
watch(() => [c.value.state, c.value.scheduledFor], follow, { immediate: true })
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(waiting)
})
</script>

<template>
  <PageRecord
    :title="c.name"
    :status="{ label: t(`communications.notices.state.${c.state}`), tone: TONE[c.state] }"
    :actions="actions"
    :summary="summary"
    record-type="communications.campaign"
    :record-id="c.id"
    :tabs="tabs"
    :trail="trail"
    :checklist="false"
  >
    <template #tab-overview>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm">
          {{ t(`communications.record.explain.${c.state}`, { count: c.handedCount, when: c.scheduledFor ? dateTime(c.scheduledFor) : '' }) }}
        </p>
      </div>
    </template>
    <template #tab-content>
      <CommunicationsNoticeContent
        :campaign-id="c.id"
        :inbox="c.side === 'members'"
      />
    </template>
    <template #tab-results>
      <CommunicationsNoticeResults :campaign-id="c.id" />
    </template>
  </PageRecord>
</template>
