<!-- Funds (FR-05): where gifts go, in the order donors see them, one the default for gifts with no
     fund chosen. A restricted fund says what it is for, and stays restricted once it has received
     a gift. Archived funds sit below a divider. A fund shows the conditions of grants credited to it (GR4). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

interface Condition { grantId: string, title: string, funderName: string, conditions: string }
interface Fund { id: string, name: string, purpose: string | null, restricted: boolean, isDefault: boolean, offered: boolean, state: 'active' | 'archived', received: boolean, conditions: Condition[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { offer } = useUndo()
const toast = useToast()
const { toRefusal } = useRefusal()
const { data, status, error, refresh } = await useAPI<{ funds: Fund[] }>('/api/fundraising/funds', { key: 'fundraising:funds' })
const live = computed(() => (data.value?.funds ?? []).filter(f => f.state === 'active'))
const archived = computed(() => (data.value?.funds ?? []).filter(f => f.state === 'archived'))
const describe = (f: Fund) => [
  f.isDefault ? t('fundraising.funds.default') : null,
  f.restricted ? t('fundraising.funds.restricted') : null,
  f.offered ? null : t('fundraising.funds.not-offered'),
  f.purpose,
].filter(Boolean).join(' · ')

const editing = ref<Fund | null | undefined>(undefined)
async function change(f: Fund, body: Record<string, unknown>) {
  await $api(`/api/fundraising/funds/${f.id}` as string, { method: 'PATCH', body })
  await refresh()
}
// Each change says it is done and offers the change back; the old default comes back by being made default again.
async function attempt(f: Fund, body: Record<string, unknown>, done: string, undo?: { fund: Fund, body: Record<string, unknown> }) {
  try {
    await change(f, body)
    offer(t(done, { name: f.name }), undo && (() => change(undo.fund, undo.body)))
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
const makeDefault = (f: Fund) => {
  const was = live.value.find(d => d.isDefault)
  return attempt(f, { isDefault: true }, 'fundraising.funds.default-toast', was && { fund: was, body: { isDefault: true } })
}
const actions = (f: Fund): DropdownMenuItem[] => [
  { label: t('fundraising.funds.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = f } },
  ...(!f.isDefault && f.state === 'active' ? [{ label: t('fundraising.funds.make-default'), icon: 'i-lucide-star', onSelect: () => makeDefault(f) }] : []),
  ...(f.isDefault
    ? []
    : [f.state === 'archived'
        ? { label: t('fundraising.funds.restore'), icon: 'i-lucide-archive-restore', onSelect: () => attempt(f, { archived: false }, 'fundraising.funds.restored-toast', { fund: f, body: { archived: true } }) }
        : { label: t('fundraising.funds.archive'), icon: 'i-lucide-archive', onSelect: () => attempt(f, { archived: true }, 'fundraising.funds.archived-toast', { fund: f, body: { archived: false } }) }]),
]
</script>

<template>
  <PageFrame
    :title="t('fundraising.navigation.funds.label')"
    :description="t('fundraising.funds.help')"
  >
    <template #primary>
      <PageActions :actions="[{ label: t('fundraising.funds.new'), icon: 'i-lucide-plus', onSelect: () => { editing = null } }]" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <RecordList :label="t('fundraising.navigation.funds.label')">
          <RecordListItem
            v-for="f in live"
            :key="f.id"
            icon="i-lucide-piggy-bank"
            :name="f.name"
            :description="describe(f)"
          >
            <RowActions
              :items="actions(f)"
              :label="t('fundraising.funds.actions', { name: f.name })"
            />
            <template
              v-if="f.conditions.length"
              #below
            >
              <p class="text-xs font-medium text-muted">
                {{ t('fundraising.funds.conditions-heading') }}
              </p>
              <ul
                class="mt-1 space-y-1 text-sm text-muted"
                :aria-label="t('fundraising.funds.conditions', { name: f.name })"
              >
                <li
                  v-for="c in f.conditions"
                  :key="c.grantId"
                  class="whitespace-pre-line"
                >
                  {{ t('fundraising.funds.condition', { funder: c.funderName, title: c.title, conditions: c.conditions }) }}
                </li>
              </ul>
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('fundraising.funds.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('fundraising.funds.archived')">
            <RecordListItem
              v-for="f in archived"
              :key="f.id"
              icon="i-lucide-piggy-bank"
              :name="f.name"
              :description="describe(f)"
              muted
            >
              <RowActions
                :items="actions(f)"
                :label="t('fundraising.funds.actions', { name: f.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FundraisingFundDialog
      :fund="editing"
      @close="editing = undefined"
      @saved="refresh()"
    />
  </PageFrame>
</template>
