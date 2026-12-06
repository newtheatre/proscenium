<!-- An inspection session (S7, INV-29): one kind over many items, such as a PAT day. Scan, enter the
     readings, Pass or Fail, next. A contractor's firm and certificate are given once for the session (N5). -->
<script setup lang="ts">
import type { DueList } from '../../../../../shared/inspections'

definePageMeta({ layout: 'live' })

const { t } = useT()
const { day } = useDates()
const route = useRoute()
const kindId = computed(() => String(route.query.kind ?? ''))
const { data } = await useAPI<DueList>('/api/inventory/inspections', { key: 'inventory:inspections' })
const kind = computed(() => data.value?.kinds.find(k => k.id === kindId.value))
const today = computed(() => data.value?.today)
const { code, contractor, certificate, current, readings, fault, override, done, unmet, refusal, busy, scan, record } = useInspectionSession(kindId, today)
function scanned(read: string) {
  code.value = read
  void scan()
}
const needsCertificate = computed(() => kind.value?.certificate === 'required' && !certificate.value)
const blocked = computed(() => (unmet.value.length > 0 && !override.value) || needsCertificate.value)
const outcome = (d: (typeof done.value)[number]) => d.answer.restored
  ? t('inventory.inspection.restored')
  : d.answer.stillOut.length ? t('inventory.inspection.still-out') : t(`inventory.inspection.result.${d.result}`)
</script>

<template>
  <PageLive
    :title="t('inventory.inspections.session', { kind: kind?.name ?? '' })"
    :context="today ? day(today) : undefined"
    back="/console/inventory/inspections"
  >
    <div class="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6">
      <UFormField
        v-if="kind?.contractorAllowed"
        :label="t('inventory.inspection.contractor')"
        :help="t('inventory.inspections.contractor-help')"
      >
        <UInput
          v-model="contractor"
          maxlength="120"
        />
      </UFormField>
      <UFormField
        v-if="kind && kind.certificate !== 'none'"
        :label="t('inventory.inspection.certificate')"
        :help="t('inventory.inspections.certificate-help')"
        :required="kind.certificate === 'required'"
        :error="needsCertificate && current ? t('inventory.inspection.certificate-needed') : undefined"
      >
        <UFileUpload
          v-model="certificate"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          :label="t('inventory.inspection.certificate-drop')"
          layout="list"
        />
      </UFormField>
      <UForm
        class="flex items-end gap-2"
        :state="{ code }"
        novalidate
        @submit="scan"
      >
        <UFormField
          name="code"
          :label="t('inventory.inspections.scan')"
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
          :label="t('inventory.items.scan')"
          @scanned="scanned"
        />
      </UForm>
      <RefusalNotice :refusal="refusal" />
      <EmptyState
        v-if="!current"
        icon="i-lucide-scan-barcode"
        :title="t('inventory.inspections.empty')"
        :description="t('inventory.inspections.empty-help')"
      />
      <section
        v-else
        class="space-y-4 rounded-md border border-default p-4"
        :aria-label="`${current.tag} · ${current.name}`"
      >
        <div>
          <p class="font-medium">
            {{ current.tag }} · {{ current.name }}
          </p>
          <p class="text-sm text-muted">
            {{ [current.nextDueOn ? t('inventory.item.due-on', { date: day(current.nextDueOn) }) : t('inventory.inspection.retest'), current.lastResult ? t('inventory.inspections.last', { result: t(`inventory.inspection.result.${current.lastResult}`) }) : null].filter(Boolean).join(' · ') }}
          </p>
        </div>
        <UFormField :label="t('inventory.inspection.readings')">
          <UInput
            v-model="readings"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          :label="t('inventory.inspection.fault')"
          :help="t('inventory.inspections.fault-help')"
        >
          <UTextarea
            v-model="fault"
            maxlength="2000"
            :rows="2"
          />
        </UFormField>
        <UAlert
          v-if="unmet.length"
          color="warning"
          variant="subtle"
          :title="t('inventory.inspections.unmet', { needs: unmet.map(n => n.label).join(', ') })"
          :description="current.canOverride ? t('inventory.inspections.override-help') : t('inventory.inspections.no-override')"
        />
        <UCheckbox
          v-if="unmet.length && current.canOverride"
          v-model="override"
          :label="t('inventory.inspection.override')"
        />
        <div class="flex justify-end gap-2">
          <UButton
            color="error"
            variant="outline"
            size="lg"
            icon="i-lucide-circle-x"
            :label="t('inventory.inspection.result.fail')"
            :loading="busy"
            :disabled="blocked"
            @click="record('fail')"
          />
          <UButton
            size="lg"
            icon="i-lucide-circle-check"
            :label="t('inventory.inspection.result.pass')"
            :loading="busy"
            :disabled="blocked"
            @click="record('pass')"
          />
        </div>
      </section>
      <PageSection
        v-if="done.length"
        :title="t('inventory.inspections.done', { count: done.length })"
      >
        <RecordList :label="t('inventory.inspections.done', { count: done.length })">
          <RecordListItem
            v-for="d in done"
            :key="d.answer.inspectionId"
            :to="`/console/inventory/items/${d.itemId}`"
            :icon="d.result === 'pass' ? 'i-lucide-circle-check' : 'i-lucide-circle-x'"
            :name="`${d.tag} · ${d.name}`"
            :description="outcome(d)"
          />
        </RecordList>
      </PageSection>
    </div>
  </PageLive>
</template>
