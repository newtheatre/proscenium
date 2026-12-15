<!-- Actions (GV-29): every action of the bodies whose meetings the person runs, open and overdue first,
     narrowed by body; done and dropped ones sit below a divider. With all bodies shown, the window asks which. -->
<script setup lang="ts">
import type { ActionRow } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ bodies: { id: string, name: string }[], actions: ActionRow[] }>('/api/governance/actions', { key: 'governance:actions' })
const closing = useMeetingActions(refresh)
const body = useListFilterInAddress('body', 'all')
const showClosed = ref(false)
const editing = ref<ActionRow | null>(null)
const dialogOpen = ref(false)
const bodies = computed(() => data.value?.bodies ?? [])
const bodyItems = computed(() => [{ value: 'all', label: t('governance.actions-list.all-bodies') }, ...bodies.value.map(b => ({ value: b.id, label: b.name }))])
const bodyName = computed(() => `${t('governance.actions-list.filter-body')}: ${bodyItems.value.find(i => i.value === body.value)?.label ?? ''}`)
const shown = computed(() => (data.value?.actions ?? []).filter(a => body.value === 'all' || a.bodyId === body.value))
const open = computed(() => shown.value.filter(a => a.state === 'open'))
const closed = computed(() => shown.value.filter(a => a.state !== 'open'))
// A new action belongs to one body: the one chosen, the only one there is, or one the window asks for.
const newFor = computed(() => body.value !== 'all' ? body.value : bodies.value.length === 1 ? bodies.value[0]!.id : '')
const dialogBody = computed(() => editing.value?.bodyId ?? newFor.value)
function edit(a: ActionRow | null) {
  editing.value = a
  dialogOpen.value = true
}
</script>

<template>
  <PageFrame :title="t('governance.navigation.actions.label')">
    <template #primary>
      <UButton
        v-if="bodies.length"
        icon="i-lucide-plus"
        :label="t('governance.action-form.new')"
        @click="edit(null)"
      />
    </template>
    <template
      v-if="bodies.length > 1"
      #toolbar
    >
      <USelectMenu
        v-model="body"
        value-key="value"
        :items="bodyItems"
        :aria-label="bodyName"
        class="min-w-48"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <RefusalNotice :refusal="closing.refusal.value" />
      <EmptyState
        v-if="!shown.length"
        icon="i-lucide-square-check-big"
        :title="t('governance.actions-list.none.title')"
        :description="t('governance.actions-list.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <GovernanceActionList
          v-if="open.length"
          :actions="open"
          :label="t('governance.navigation.actions.label')"
          edit
          close
          show-meeting
          @edit="edit"
          @close="closing.close"
        />
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('governance.actions-list.none-open') }}
        </p>
        <CollapsibleDivider
          v-model:open="showClosed"
          :label="t('governance.actions-list.closed-divider')"
          :count="closed.length"
        />
        <GovernanceActionList
          v-if="showClosed && closed.length"
          :actions="closed"
          :label="t('governance.actions-list.closed-divider')"
          show-meeting
        />
      </div>
    </DataBoundary>
    <GovernanceActionDialog
      v-if="bodies.length"
      v-model:open="dialogOpen"
      :body-id="dialogBody"
      :bodies="bodies"
      :action="editing"
      @saved="refresh()"
    />
  </PageFrame>
</template>
