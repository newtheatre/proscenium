<!-- One fault (S8, INV-37): the item, whether it is out of service, who reported it, the photos and
     what was done. A lead repairs it, writes it off, reopens it or changes whether it is unsafe. -->
<script setup lang="ts">
import type { FaultPage } from '../../../../../shared/faults'
import type { Closing } from '../../../../composables/useFaultPage'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status: loading, error, refresh } = await useAPI<FaultPage>(() => `/api/inventory/faults/${encodeURIComponent(id.value)}`, { key: `inventory:fault:${id.value}` })
const { status, summary, refusal, busy, close, reopen, setUnsafe } = useFaultPage(data, refresh)
const closing = ref<Closing['outcome'] | null>(null)

const open = computed(() => data.value?.fault.state === 'open')
const primary = computed(() => open.value ? { label: t('inventory.fault.repair'), icon: 'i-lucide-wrench' } : undefined)
const actions = computed(() => {
  const f = data.value?.fault
  if (!f) return []
  if (f.state === 'repaired') return [[{ label: t('inventory.fault.reopen'), icon: 'i-lucide-rotate-ccw', onSelect: () => { void reopen() } }]]
  if (f.state !== 'open') return []
  return [
    [{ label: t(f.unsafe ? 'inventory.fault.mark-usable' : 'inventory.fault.mark-unsafe'), icon: f.unsafe ? 'i-lucide-circle-check' : 'i-lucide-octagon-alert', onSelect: () => { void setUnsafe(!f.unsafe) } }],
    [{ label: t('inventory.fault.write-off'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { closing.value = 'written-off' } }],
  ]
})
const trail = computed(() => [{ label: t('inventory.navigation.faults.label'), to: '/console/inventory/faults' }])
const tabs = computed(() => [{ id: 'details', label: t('inventory.fault.tab') }])

async function save(c: Closing) {
  if (await close(c)) closing.value = null
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="loading"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="t('inventory.fault.title', { item: `${d.fault.tag} · ${d.fault.name}` })"
        :status="status"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="inventory.fault"
        :record-id="d.fault.id"
        :tabs="tabs"
        :trail="trail"
        @primary="closing = 'repaired'"
      >
        <template #tab-details>
          <div class="max-w-2xl space-y-6">
            <RefusalNotice
              v-if="!closing"
              :refusal="refusal"
            />
            <PageSection :title="t('inventory.fault.description')">
              <p class="whitespace-pre-line text-sm">
                {{ d.fault.description }}
              </p>
            </PageSection>
            <PageSection
              v-if="d.fault.resolution"
              :title="t(d.fault.state === 'written-off' ? 'inventory.fault.why-written-off' : 'inventory.fault.what-was-done')"
            >
              <p class="whitespace-pre-line text-sm">
                {{ d.fault.resolution }}
              </p>
            </PageSection>
            <PageSection
              v-if="d.photos.length"
              :title="t('inventory.fault.photos')"
            >
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <a
                  v-for="(p, n) in d.photos"
                  :key="p.id"
                  :href="p.url"
                  target="_blank"
                  rel="noopener"
                >
                  <img
                    :src="p.url"
                    :alt="t('inventory.fault.photo-alt', { n: n + 1, item: d.fault.tag })"
                    class="aspect-square w-full rounded-md border border-default object-cover"
                  >
                </a>
              </div>
            </PageSection>
          </div>
        </template>
      </PageRecord>
      <InventoryFaultCloseDialog
        v-model:outcome="closing"
        :busy="busy"
        :refusal="refusal"
        @save="save"
      />
    </template>
  </DataBoundary>
</template>
