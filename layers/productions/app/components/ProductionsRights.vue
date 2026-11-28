<!-- A production's rights (S4, S19; PD-21, PD-22): every licence it needs, whether they are all secured, and
     for those who manage them, adding and moving each through its life cycle. -->
<script setup lang="ts">
import type { LicenceMove, LicenceRow, RightsPage } from '../../shared/rights'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<RightsPage>(() => `/api/productions/${encodeURIComponent(props.productionId)}/licences`, { key: `productions:rights:${props.productionId}` })
const editing = ref<LicenceRow | null>(null)
const dialog = ref(false)
const moving = ref<LicenceRow | null>(null)
const move = ref<LicenceMove>('apply')
const moveOpen = ref(false)
function edit(l: LicenceRow | null) {
  editing.value = l
  dialog.value = true
}
function step(l: LicenceRow, to: LicenceMove) {
  moving.value = l
  move.value = to
  moveOpen.value = true
}
async function saved(message: string) {
  toast.add({ title: message, color: 'success' })
  await refresh()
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
      <PageSection
        :title="t('productions.licences.title')"
        :description="t('productions.licences.help')"
      >
        <template #actions>
          <StatusBadge
            v-if="d.licences.length"
            :tone="d.secured ? 'success' : 'warning'"
            :label="d.secured ? t('productions.licences.secured') : t('productions.licences.not-secured')"
          />
          <UButton
            v-if="d.canManage"
            icon="i-lucide-plus"
            :label="t('productions.licences.new')"
            @click="edit(null)"
          />
        </template>
        <EmptyState
          v-if="!d.licences.length"
          icon="i-lucide-scroll-text"
          :title="t('productions.licences.empty')"
          :description="t('productions.licences.empty-help')"
        />
        <div
          v-else
          class="space-y-4"
        >
          <ProductionsLicenceCard
            v-for="l in d.licences"
            :key="l.id"
            :production-id="productionId"
            :licence="l"
            :can-manage="d.canManage"
            :today="d.today"
            @edit="edit(l)"
            @changed="refresh()"
            @move="to => step(l, to)"
          />
        </div>
      </PageSection>
      <ProductionsLicenceDialog
        v-model:open="dialog"
        :production-id="productionId"
        :licence="editing"
        :page="d"
        @saved="saved"
      />
      <ProductionsLicenceMoveDialog
        v-model:open="moveOpen"
        :production-id="productionId"
        :licence="moving"
        :move="move"
        :today="d.today"
        @saved="saved"
      />
    </template>
  </DataBoundary>
</template>
