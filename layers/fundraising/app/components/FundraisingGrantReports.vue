<!-- The reports an award owes its funder (FR-51, GR6), soonest due first: each marked sent with the
     day or waived with a reason, and one past its day marked overdue. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Grant, GrantReport } from '../composables/useGrantText'

const props = defineProps<{ grant: Grant, reports: GrantReport[], canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { day } = useDates()
const text = useGrantText()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const adding = ref(false)
const settling = ref<{ report: GrantReport, step: 'send' | 'waive' } | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed(() => props.canManage && props.grant.state === 'awarded')

async function remove(r: GrantReport) {
  refusal.value = null
  try {
    await $api(`/api/fundraising/grants/${props.grant.id}/reports/${r.id}` as string, { method: 'DELETE', body: {} })
    // A removed report was still due, so adding it back with its kind and day undoes the removal.
    offer(t('fundraising.grant.report-removed'), async () => {
      await $api(`/api/fundraising/grants/${props.grant.id}/reports` as string, { method: 'POST', body: { kind: r.kind, dueOn: r.dueOn }, headers: { 'idempotency-key': crypto.randomUUID() } })
      emit('changed')
    })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const menu = (r: GrantReport): DropdownMenuItem[][] => [
  [
    { label: t('fundraising.grant.report-step.send'), icon: 'i-lucide-send', onSelect: () => { settling.value = { report: r, step: 'send' } } },
    { label: t('fundraising.grant.report-step.waive'), icon: 'i-lucide-circle-slash', onSelect: () => { settling.value = { report: r, step: 'waive' } } },
  ],
  [{ label: t('fundraising.grant.report-remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove(r) } }],
]
const describe = (r: GrantReport) => [
  r.state === 'sent' ? t('fundraising.grant.report-sent-on', { date: day(r.sentOn!) }) : r.state === 'waived' ? t('fundraising.grant.report-waived') : t('fundraising.grant.report-due-on', { date: day(r.dueOn) }),
  r.note,
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <div
      v-if="open"
      class="flex justify-end"
    >
      <UButton
        icon="i-lucide-plus"
        variant="outline"
        :label="t('fundraising.grant.report-new')"
        @click="adding = true"
      />
    </div>
    <EmptyState
      v-if="!reports.length"
      icon="i-lucide-file-text"
      :title="t('fundraising.grant.reports-empty')"
      :description="t(grant.state === 'awarded' ? 'fundraising.grant.reports-empty-help' : 'fundraising.grant.reports-not-awarded')"
    />
    <RecordList
      v-else
      :label="t('fundraising.grant.reports')"
    >
      <RecordListItem
        v-for="r in reports"
        :key="r.id"
        icon="i-lucide-file-text"
        :name="text.kind(r)"
        :description="describe(r)"
        :muted="r.state !== 'due'"
      >
        <StatusBadge
          v-if="r.overdue"
          tone="warning"
          :label="t('fundraising.grant.report-overdue')"
        />
        <RowActions
          v-if="open && r.state === 'due'"
          :items="menu(r)"
          :label="t('fundraising.grant.report-actions', { kind: text.kind(r) })"
        />
      </RecordListItem>
    </RecordList>
    <FundraisingGrantReportDialog
      :grant="grant"
      :adding="adding"
      :settling="settling"
      @close="adding = false; settling = null"
      @saved="emit('changed')"
    />
  </div>
</template>
