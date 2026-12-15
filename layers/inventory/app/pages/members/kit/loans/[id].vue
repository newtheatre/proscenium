<!-- One of my loans (S14, INV-27): its state, dates and lines, read-only; a request can be cancelled,
     and more time asked for once it is agreed (INV-26, L10). -->
<script setup lang="ts">
import type { LoanDetail, LoanLine } from '../../../../../shared/loans'

const { t } = useT()
const { range, day } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ loan: LoanDetail }>(() => `/api/inventory/my/loans/${encodeURIComponent(id.value)}`, { key: `inventory:my-loan:${id.value}` })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const lineName = (l: LoanLine) => l.tag ? `${l.tag} · ${l.name}` : (l.wanted ?? '')
const asking = ref(false)

async function write(path: string, body: object, done: string): Promise<boolean> {
  refusal.value = null
  try {
    await $api(`/api/inventory/loans/${id.value}${path}`, { method: 'POST', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return false
  }
}
const { confirm } = useConfirm()
async function cancel() {
  const department = data.value?.loan.department ?? ''
  if (await confirm({ verb: t('inventory.borrow.cancel-confirm.verb'), thing: t('inventory.borrow.cancel-confirm.thing', { department }), consequence: t('inventory.borrow.cancel-confirm.consequence'), button: t('inventory.borrow.cancel') })) await write('/cancel', {}, t('inventory.borrow.cancelled'))
}
async function askMoreTime(dueBackOn: string) {
  if (await write('/more-time', { dueBackOn }, t('inventory.borrow.more-time-asked'))) asking.value = false
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="d.loan.department"
        :description="[t(`inventory.loan-states.${d.loan.state}`), range(d.loan.startsAt, d.loan.dueBackOn)].join(' · ')"
        :trail="[{ label: t('inventory.borrow.my-loans'), to: '/members/kit/loans' }]"
        width="reading"
      >
        <template
          v-if="d.loan.can.cancel || d.loan.can.askMoreTime"
          #primary
        >
          <UButton
            v-if="d.loan.can.cancel"
            color="neutral"
            variant="outline"
            icon="i-lucide-ban"
            :label="t('inventory.borrow.cancel')"
            loading-auto
            @click="cancel"
          />
          <UButton
            v-else-if="!d.loan.moreTimeOn"
            icon="i-lucide-calendar-clock"
            :label="t('inventory.borrow.ask-more-time')"
            @click="asking = true"
          />
        </template>
        <div class="space-y-4">
          <RefusalNotice
            v-if="!asking"
            :refusal="refusal"
          />
          <UAlert
            v-if="d.loan.moreTimeOn"
            color="info"
            variant="subtle"
            icon="i-lucide-calendar-clock"
            :title="t('inventory.borrow.more-time-waiting', { day: day(d.loan.moreTimeOn) })"
          />
          <p
            v-if="d.loan.purpose"
            class="text-sm"
          >
            {{ d.loan.purpose }}
          </p>
          <UAlert
            v-if="d.loan.declineNote"
            color="neutral"
            variant="subtle"
            :title="t('inventory.loan.decline-note')"
            :description="d.loan.declineNote"
          />
          <PageSection
            v-if="(d.loan.guidance || d.loan.contact) && ['requested', 'approved', 'out'].includes(d.loan.state)"
            :title="t('inventory.borrow.collecting')"
          >
            <MarkdownText
              v-if="d.loan.guidance"
              :text="d.loan.guidance"
            />
            <p
              v-if="d.loan.contact"
              class="text-sm text-muted"
            >
              {{ t('inventory.borrow.ask', { contact: d.loan.contact }) }}
            </p>
          </PageSection>
          <RecordList :label="t('inventory.loan.lines')">
            <RecordListItem
              v-for="l in d.loan.lineList"
              :key="l.id"
              icon="i-lucide-package"
              :name="lineName(l)"
              :description="t(`inventory.line-states.${l.state}`)"
              :muted="l.state === 'cancelled'"
            />
          </RecordList>
        </div>
      </PageFrame>
      <InventoryDueBackDialog
        v-model:open="asking"
        :title="t('inventory.borrow.ask-more-time')"
        :help="t('inventory.borrow.ask-more-time-help')"
        :action="t('inventory.borrow.ask-more-time')"
        :due-back-on="d.loan.dueBackOn"
        later
        :refusal="refusal"
        :save="askMoreTime"
      />
    </template>
  </DataBoundary>
</template>
