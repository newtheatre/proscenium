<!-- Rights holders (S11, PD-20): the publishers and agents the theatre licenses from. Archived ones sit
     below a divider and stay on the licences that name them. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { HolderRow } from '../../../../../shared/rights'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ holders: HolderRow[] }>('/api/productions/rights-holders', { key: 'productions:rights-holders' })
const live = computed(() => (data.value?.holders ?? []).filter(h => !h.archived))
const archived = computed(() => (data.value?.holders ?? []).filter(h => h.archived))
const describe = (h: HolderRow) => [h.licensingEmail, t('productions.holders.licences', { count: h.licences })].filter(Boolean).join(' · ')

const editing = ref<HolderRow | null>(null)
const open = ref(false)
function start(h: HolderRow | null) {
  editing.value = h
  open.value = true
}
const setArchived = async (h: HolderRow, value: boolean) => {
  await $api(`/api/productions/rights-holders/${h.id}` as string, { method: 'PATCH', body: { archived: value } })
  await refresh()
}
async function archive(h: HolderRow, value: boolean) {
  try {
    await setArchived(h, value)
    if (value) offer(t('productions.holders.archived-toast', { name: h.name }), () => setArchived(h, false))
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
async function saved(message: string) {
  toast.add({ title: message, color: 'success' })
  await refresh()
}
const actions = (h: HolderRow): DropdownMenuItem[] => [
  { label: t('productions.holders.edit-short'), icon: 'i-lucide-pencil', onSelect: () => start(h) },
  h.archived
    ? { label: t('productions.holders.restore'), icon: 'i-lucide-archive-restore', onSelect: () => archive(h, false) }
    : { label: t('productions.holders.archive'), icon: 'i-lucide-archive', onSelect: () => archive(h, true) },
]
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.rights-holders.label')"
    :description="t('productions.holders.help')"
  >
    <template #primary>
      <PageActions :actions="[{ label: t('productions.holders.new'), icon: 'i-lucide-plus', onSelect: () => start(null) }]" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.holders.length"
        icon="i-lucide-building-2"
        :title="t('productions.holders.empty')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <RecordList :label="t('productions.navigation.rights-holders.label')">
          <RecordListItem
            v-for="h in live"
            :key="h.id"
            icon="i-lucide-building-2"
            :name="h.name"
            :description="describe(h)"
          >
            <RowActions
              :items="actions(h)"
              :label="t('productions.holders.actions', { name: h.name })"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('productions.holders.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('productions.holders.archived')">
            <RecordListItem
              v-for="h in archived"
              :key="h.id"
              icon="i-lucide-building-2"
              :name="h.name"
              :description="describe(h)"
              muted
            >
              <RowActions
                :items="actions(h)"
                :label="t('productions.holders.actions', { name: h.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <ProductionsHolderDialog
      v-model:open="open"
      :holder="editing"
      @saved="saved"
    />
  </PageFrame>
</template>
