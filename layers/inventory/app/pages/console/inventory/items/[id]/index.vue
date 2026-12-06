<!-- One item (S2, INV-16; wireframe 1): what it is, where it is, whether it is safe to lend and who
     has it, without a click. Replacement value, owner and serial number only for those who may
     change it (I9). -->
<script setup lang="ts">
import type { DisposalDraft } from '../../../../../composables/useDisposals'
import type { ItemPage } from '../../../../../../shared/items'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<ItemPage>(() => `/api/inventory/items/${encodeURIComponent(id.value)}`, { key: `inventory:item:${id.value}` })
const { summary, details, history } = useItemPage(data)
const moving = ref<{ id: string, tag: string, homeLocationId: string }[]>([])
const disposing = ref(false)
const { refusal: disposalRefusal, busy: disposalBusy, methodItems, describe, propose, decide, finish } = useDisposals(refresh)
async function proposeIt(draft: DisposalDraft) {
  if (await propose(id.value, draft)) disposing.value = false
}

const editable = computed(() => !!data.value?.editable && data.value.item.state !== 'disposed')
// A label scanned on the floor lands here, so the likeliest next step leads: take it back when it is
// out, otherwise edit it, otherwise report a fault.
const edit = computed(() => editable.value ? { label: t('inventory.item.edit'), icon: 'i-lucide-pencil', to: `/console/inventory/items/${id.value}/edit` } : undefined)
const takeBack = computed(() => data.value?.loan && data.value.issuing ? { label: t('inventory.item.take-back'), icon: 'i-lucide-undo-2', to: `/console/inventory/desk?code=${encodeURIComponent(data.value.item.tag)}` } : undefined)
const report = computed(() => data.value?.reporting && data.value.item.state !== 'disposed' ? { label: t('inventory.fault.report'), icon: 'i-lucide-triangle-alert', to: `/console/inventory/faults/new?item=${encodeURIComponent(id.value)}` } : undefined)
const lend = computed(() => {
  const d = data.value
  return d?.lending && d.item.lendable && d.item.state === 'active' && !d.item.onLoan ? { label: t('inventory.item.lend'), icon: 'i-lucide-hand-helping', to: `/console/inventory/loans/new?item=${encodeURIComponent(id.value)}` } : undefined
})
const primary = computed(() => takeBack.value ?? edit.value ?? report.value)
const actions = computed(() => [
  [primary.value === edit.value ? undefined : edit.value, lend.value].filter(a => a !== undefined),
  [{ label: t('inventory.labels.print-one'), icon: 'i-lucide-qr-code', to: `/console/inventory/labels?items=${encodeURIComponent(id.value)}` }],
  editable.value && data.value ? [{ label: t('inventory.items.move'), icon: 'i-lucide-move', onSelect: () => { moving.value = [data.value!.item] } }] : [],
  report.value && primary.value !== report.value ? [report.value] : [],
  editable.value && !data.value?.disposal ? [{ label: t('inventory.disposal.propose'), icon: 'i-lucide-archive-x', color: 'error' as const, onSelect: () => { disposing.value = true } }] : [],
].filter(group => group.length))
const trail = computed(() => [{ label: t('inventory.navigation.items.label'), to: '/console/inventory' }])
const tabs = computed(() => [
  { id: 'details', label: t('inventory.item.tab.details') },
  { id: 'inspections', label: t('inventory.item.tab.inspections') },
  { id: 'faults', label: t('inventory.item.tab.faults') },
  { id: 'history', label: t('inventory.item.tab.history') },
])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="`${d.item.tag} · ${d.item.name}`"
        :status="{ label: t(`inventory.item-states.${d.item.state}`), tone: ITEM_STATE_TONE[d.item.state] }"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="inventory.item"
        :record-id="d.item.id"
        :tabs="tabs"
        :trail="trail"
      >
        <template #tab-details>
          <div class="max-w-2xl space-y-6">
            <UAlert
              v-if="d.disposal"
              color="warning"
              variant="subtle"
              icon="i-lucide-archive-x"
              :title="t(`inventory.disposal.banner.${d.disposal.state}`)"
              :description="describe(d.disposal)"
            >
              <template #actions>
                <InventoryDisposalButtons
                  :disposal="d.disposal"
                  :busy="disposalBusy"
                  @decide="decide(d.disposal.id, $event)"
                  @finish="finish(d.disposal.id)"
                />
              </template>
            </UAlert>
            <RefusalNotice
              v-if="!disposing"
              :refusal="disposalRefusal"
            />
            <MarkdownText
              v-if="d.item.description"
              :text="d.item.description"
            />
            <FactStrip :facts="details" />
            <PageSection
              v-if="d.item.requirements.length"
              :title="t('inventory.item.training')"
            >
              <ul class="list-inside list-disc text-sm">
                <li
                  v-for="r in d.item.requirements"
                  :key="r"
                >
                  {{ r }}
                </li>
              </ul>
            </PageSection>
            <InventoryItemFiles
              :item-id="d.item.id"
              :files="d.files"
              :editable="editable"
              @changed="refresh()"
            />
            <PageSection
              v-if="d.item.contents.length"
              :title="t('inventory.item.contents')"
            >
              <RecordList
                flush
                :label="t('inventory.item.contents')"
              >
                <RecordListItem
                  v-for="c in d.item.contents"
                  :key="c.id"
                  :to="`/console/inventory/items/${c.id}`"
                  icon="i-lucide-package"
                  :name="`${c.tag} · ${c.name}`"
                />
              </RecordList>
            </PageSection>
          </div>
        </template>
        <template #tab-inspections>
          <InventoryItemInspections
            :page="d"
            @changed="refresh()"
          />
        </template>
        <template #tab-faults>
          <InventoryItemFaults :page="d" />
        </template>
        <template #tab-history>
          <RecordList :label="t('inventory.item.tab.history')">
            <RecordListItem
              v-for="h in history"
              :key="h.id"
              icon="i-lucide-history"
              :name="h.what"
              :description="[h.detail, h.when].filter(Boolean).join(' · ')"
            />
          </RecordList>
        </template>
      </PageRecord>
      <InventoryMoveDialog
        v-model:items="moving"
        @moved="refresh()"
      />
      <InventoryDisposeDialog
        v-model:open="disposing"
        :item="d.item"
        :methods="methodItems(d.item)"
        :busy="disposalBusy"
        :refusal="disposalRefusal"
        @save="proposeIt"
      />
    </template>
  </DataBoundary>
</template>
