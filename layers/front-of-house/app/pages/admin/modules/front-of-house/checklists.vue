<!-- Checklists (Front of house specification, part 5, "Console"): the lists worked through on the
     night, such as opening the house, with their items in order. An item can ask for a reading, such
     as a fridge's temperature. A run keeps the items it started with, so changing a list is safe. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Checklist } from '../../../../composables/useChecklistForm'

interface Choices {
  venues: { id: string, name: string }[]
  duties: { id: string, name: string }[]
}

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const undo = useUndo()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ checklists: Checklist[], archived?: Checklist[] }>('/api/front-of-house/checklists', { key: 'front-of-house:checklists' })
const { data: choices } = await useAPI<Choices>('/api/front-of-house/choices', { key: 'front-of-house:choices' })

const ANY = ANY_CHECKLIST_PLACE
const moments = computed(() => (['pre-show', 'post-show', 'other'] as const).map(value => ({ value, label: t(`front-of-house.checklists.moment.${value}`) })))
const venueItems = computed(() => [{ value: ANY, label: t('front-of-house.any-venue') }, ...(choices.value?.venues ?? []).map(v => ({ value: v.id, label: v.name }))])
const dutyItems = computed(() => [{ value: ANY, label: t('front-of-house.checklists.any-duty') }, ...(choices.value?.duties ?? []).map(d => ({ value: d.id, label: d.name }))])
const venueName = (id: string | null) => id ? choices.value?.venues.find(v => v.id === id)?.name ?? '' : t('front-of-house.any-venue')
const describe = (list: Checklist) => [t(`front-of-house.checklists.moment.${list.moment}`), venueName(list.venueId), t('front-of-house.checklists.items', { count: list.items.length })].join(' · ')

const form = ref(checklistForm())
const editing = ref<Checklist | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = ref(false)

// With no list, a new one.
function edit(list?: Checklist) {
  editing.value = list ?? null
  form.value = checklistForm(list)
  refusal.value = null
  open.value = true
}
const add = () => edit()

async function save() {
  refusal.value = null
  const body = checklistBody(form.value)
  try {
    if (editing.value) await write(`/api/front-of-house/checklists/${encodeURIComponent(editing.value.id)}`, { method: 'PUT', body })
    else await write('/api/front-of-house/checklists', { method: 'POST', body })
    toast.add({ title: t(editing.value ? 'front-of-house.checklists.saved' : 'front-of-house.checklists.added', { name: body.name }), color: 'success' })
    open.value = false
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

// Archiving asks nothing first: it is undone from its own toast, or later from the archived list.
async function setArchived(list: Checklist, archived: boolean) {
  refusal.value = null
  const call = (to: boolean) => write(`/api/front-of-house/checklists/${encodeURIComponent(list.id)}/${to ? 'archive' : 'restore'}`, { method: 'POST', body: {} })
  try {
    await call(archived)
    undo.offer(t(archived ? 'front-of-house.checklists.archived' : 'front-of-house.checklists.restored', { name: list.name }), async () => {
      await call(!archived)
      await refresh()
    })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const showArchived = ref(false)

const actions = (list: Checklist): DropdownMenuItem[][] => [
  [{ label: t('front-of-house.edit'), icon: 'i-lucide-pencil', onSelect: () => edit(list) }],
  [{ label: t('front-of-house.archive.button'), icon: 'i-lucide-archive', color: 'error', onSelect: () => { void setArchived(list, true) } }],
]
const fhChecklistForm = useFormRef('fhChecklistForm')
</script>

<template>
  <PageFrame
    :title="t('front-of-house.navigation.checklists.label')"
    :description="t('front-of-house.checklists.description')"
  >
    <template #primary>
      <UButton
        icon="i-lucide-plus"
        :label="t('front-of-house.checklists.add-button')"
        @click="add"
      />
    </template>
    <div class="space-y-4">
      <RefusalNotice
        v-if="!open"
        :refusal="refusal"
      />
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: d }">
          <div class="space-y-4">
            <EmptyState
              v-if="!d.checklists.length"
              :title="t('front-of-house.checklists.empty.title')"
              :description="t('front-of-house.checklists.empty.description')"
              icon="i-lucide-list-checks"
              :action="{ label: t('front-of-house.checklists.add-button'), icon: 'i-lucide-plus', onClick: add }"
            />
            <RecordList
              v-else
              :label="t('front-of-house.navigation.checklists.label')"
            >
              <RecordListItem
                v-for="list in d.checklists"
                :key="list.id"
                :name="list.name"
                :description="describe(list)"
              >
                <RowActions
                  :items="actions(list)"
                  :label="t('front-of-house.actions-for', { name: list.name })"
                />
              </RecordListItem>
            </RecordList>
            <CollapsibleDivider
              v-model:open="showArchived"
              :label="t('front-of-house.archived.label')"
              :count="d.archived?.length ?? 0"
            >
              <RecordList :label="t('front-of-house.checklists.archived-list')">
                <RecordListItem
                  v-for="list in d.archived"
                  :key="list.id"
                  :name="list.name"
                  :description="describe(list)"
                  muted
                >
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    icon="i-lucide-archive-restore"
                    :label="t('front-of-house.restore.button')"
                    :aria-label="t('front-of-house.restore.named', { name: list.name })"
                    loading-auto
                    @click="setArchived(list, false)"
                  />
                </RecordListItem>
              </RecordList>
            </CollapsibleDivider>
          </div>
        </template>
      </DataBoundary>
    </div>

    <UModal
      v-model:open="open"
      :title="editing ? t('front-of-house.checklists.edit-title', { name: editing.name }) : t('front-of-house.checklists.add-title')"
    >
      <template #body>
        <UForm
          id="fh-checklist"
          ref="fhChecklistForm"
          class="space-y-4"
          :state="form"
          :validate="() => needs({ name: form.name })"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="name"
            :label="t('front-of-house.checklists.name')"
            required
          >
            <UInput
              v-model="form.name"
              maxlength="80"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-3">
            <UFormField :label="t('front-of-house.checklists.when')">
              <USelect
                v-model="form.moment"
                :items="moments"
                value-key="value"
              />
            </UFormField>
            <UFormField :label="t('front-of-house.venue')">
              <USelectMenu
                v-model="form.venueId"
                :items="venueItems"
                value-key="value"
              />
            </UFormField>
            <UFormField :label="t('front-of-house.checklists.duty')">
              <USelectMenu
                v-model="form.dutyId"
                :items="dutyItems"
                value-key="value"
              />
            </UFormField>
          </div>
          <FrontOfHouseChecklistItems v-model:items="form.items" />
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          :loading="fhChecklistForm?.loading"
          form="fh-checklist"
          :label="editing ? t('front-of-house.save') : t('front-of-house.checklists.add-button')"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
