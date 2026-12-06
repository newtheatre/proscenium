<!-- The kit desk (S6, wireframe 3; INV-22, INV-23): scan a loan, a label or a tag; tick what goes out
     or comes back. Going out asks who is collecting and checks what the kit needs of them; only a
     holder of the override can let it go to someone who does not meet it, choosing why (K4). The send
     button is never disabled: pressed too soon, it says what is missing beside it. -->
<script setup lang="ts">
import { OVERRIDE_REASONS } from '../../../../shared/states'
import { deskHoldUp } from '../../../utils/desk'

definePageMeta({ layout: 'live' })

const { t } = useT()
const { range } = useDates()
const { mode, code, loan, collector, overrideReason, choices, refusal, busy, waiting, ticked, unmet, scan, send } = useKitDesk()
const route = useRoute()
// The loan page and the item page send people here with the loan or the tag to open.
onMounted(() => {
  const asked = [route.query.code, route.query.loan].find((v): v is string => typeof v === 'string')
  if (asked) void scanned(asked)
})
// The camera stays open for a run of labels, saying what each one did under the picture.
const cameraSaid = ref<{ text: string, color: 'success' | 'error' } | null>(null)
async function scanned(read: string) {
  code.value = read
  const answer = await scan()
  cameraSaid.value = answer ? { text: answer.said, color: answer.ok ? 'success' : 'error' } : null
}
const modes = computed(() => [{ value: 'out', label: t('inventory.desk.mode.out') }, { value: 'back', label: t('inventory.desk.mode.back') }])
const reasonItems = computed(() => OVERRIDE_REASONS.map(r => ({ value: r, label: t(`inventory.desk.override-reasons.${r}`) })))
const action = computed(() => t(mode.value === 'out' ? 'inventory.desk.check-out' : 'inventory.desk.take-back', { count: ticked.value.length }))
// What stops the send is said beside the button, until anything it names changes.
const why = ref<string | null>(null)
watch([ticked, overrideReason, mode], () => { why.value = null })
function press() {
  const hold = deskHoldUp({ mode: mode.value, ticked: ticked.value.length, unmet: unmet.value.length, canOverride: !!loan.value?.canOverride, reason: !!overrideReason.value })
  if (hold) why.value = t(`inventory.desk.hold.${hold}`)
  else void send()
}
</script>

<template>
  <PageLive
    :title="t('inventory.desk.title')"
    :context="loan?.borrower"
    back="/console/inventory/loans"
  >
    <div class="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6">
      <URadioGroup
        v-model="mode"
        :items="modes"
        orientation="horizontal"
        variant="table"
        :legend="t('inventory.desk.mode.label')"
      />
      <UForm
        class="flex items-end gap-2"
        :state="{ code }"
        novalidate
        @submit="scan"
      >
        <UFormField
          name="code"
          :label="t('inventory.desk.scan')"
          class="flex-1"
        >
          <UInput
            v-model="code"
            autofocus
            icon="i-lucide-scan-barcode"
            autocomplete="off"
            maxlength="300"
          />
        </UFormField>
        <UButton
          type="submit"
          color="neutral"
          variant="outline"
          :label="t('inventory.desk.find')"
        />
        <CodeScanButton
          icon-only
          continuous
          :status="cameraSaid?.text"
          :status-color="cameraSaid?.color"
          @scanned="scanned"
        />
      </UForm>
      <RefusalNotice :refusal="refusal" />
      <EmptyState
        v-if="!loan"
        icon="i-lucide-scan-barcode"
        :title="t('inventory.desk.empty')"
        :description="t('inventory.desk.empty-help')"
      />
      <template v-else>
        <p class="text-sm text-muted">
          {{ [loan.department, range(loan.startsAt, loan.dueBackOn), t(`inventory.loan-states.${loan.state}`)].join(' · ') }}
        </p>
        <UAlert
          v-if="mode === 'out' && loan.startsLater"
          color="warning"
          variant="subtle"
          :title="t('inventory.desk.starts-later')"
        />
        <UFormField
          v-if="mode === 'out'"
          :label="t('inventory.desk.collector')"
          :help="loan.responsible ? t('inventory.desk.collector-help', { name: loan.responsible.name }) : undefined"
        >
          <PersonPicker
            v-model="collector"
            endpoint="/api/inventory/loans/borrowers"
          />
        </UFormField>
        <EmptyState
          v-if="!waiting.length"
          icon="i-lucide-check"
          :title="t(mode === 'out' ? 'inventory.desk.nothing-to-go' : 'inventory.desk.nothing-out')"
        />
        <ul
          v-else
          class="divide-y divide-default"
          :aria-label="t('inventory.loan.lines')"
        >
          <InventoryDeskLine
            v-for="line in waiting"
            :key="line.id"
            v-model="choices[line.id]!"
            :line="line"
            :mode="mode"
          />
        </ul>
        <UAlert
          v-if="unmet.length"
          color="warning"
          variant="subtle"
          :title="t('inventory.desk.unmet', { count: unmet.length })"
          :description="loan.canOverride ? t('inventory.desk.override-help') : t('inventory.desk.no-override')"
        />
        <UFormField
          v-if="unmet.length && loan.canOverride"
          :label="t('inventory.desk.override-reason')"
        >
          <USelect
            v-model="overrideReason"
            :items="reasonItems"
            :placeholder="t('inventory.desk.override-choose')"
          />
        </UFormField>
        <div
          v-if="waiting.length"
          class="flex flex-wrap items-center justify-end gap-x-3 gap-y-2"
        >
          <p
            class="text-sm text-error"
            role="status"
          >
            {{ why }}
          </p>
          <UButton
            :label="action"
            :loading="busy"
            size="lg"
            @click="press"
          />
        </div>
      </template>
    </div>
  </PageLive>
</template>
