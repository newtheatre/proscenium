<!-- One production template (S11, PD-11): its name (Rename in the page's menu), the kind it is the default
     for, and its items in order, dragged (or moved with the handle's arrow keys) into place. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TemplateDetail, TemplateItemRow } from '../../../../../../shared/productions'
import { PRODUCTION_KINDS } from '../../../../../../shared/productions'

interface Named { id: string, name: string }
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ template: TemplateDetail, positions: Named[] }>(() => `/api/productions/templates/${encodeURIComponent(id.value)}`, { key: `productions:template:${id.value}` })
const items = ref<TemplateItemRow[]>([])
watch(data, d => items.value = [...(d?.template.itemList ?? [])], { immediate: true })
const positions = computed(() => data.value?.positions ?? [])
const kinds = computed(() => [{ value: null, label: t('productions.templates.no-default') }, ...PRODUCTION_KINDS.map(k => ({ value: k, label: t(`productions.kinds.${k}`) }))])

const when = (i: TemplateItemRow) => i.offsetDays === 0
  ? t(`productions.templates.on-anchor.${i.anchor}`)
  : t(i.offsetDays < 0 ? 'productions.templates.days-before' : 'productions.templates.days-after', { count: Math.abs(i.offsetDays), anchor: t(`productions.templates.anchors.${i.anchor}`) })
const describe = (i: TemplateItemRow) => [
  when(i),
  positions.value.find(p => p.id === i.ownerPositionId)?.name,
  i.closesWhen ? (i.ruleAvailable ? t('productions.tasks.closes-itself', { rule: ruleLabel(i.closesWhen, positions.value, t) }) : t('productions.tasks.rule-unavailable')) : null,
].filter(Boolean).join(' · ')

async function patch(body: object, message?: string) {
  try {
    await $api(`/api/productions/templates/${encodeURIComponent(id.value)}` as string, { method: 'PATCH', body })
    if (message) toast.add({ title: message, color: 'success' })
    await refresh()
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    await refresh()
  }
}
async function move(item: TemplateItemRow, to: number) {
  const list = items.value.filter(i => i.id !== item.id)
  list.splice(to, 0, item)
  items.value = list
  try {
    await $api(`/api/productions/templates/${encodeURIComponent(id.value)}/items/order` as string, { method: 'PUT', body: { ids: list.map(i => i.id) } })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
    await refresh()
  }
}
function onReorder({ id: moved, from, to }: { id: string, from: number, to: number }) {
  const item = items.value[from]
  if (item?.id === moved) void move(item, to)
}
async function onHandleKey(event: KeyboardEvent, item: TemplateItemRow, at: number) {
  const to = at + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)
  if (to === at) return
  event.preventDefault()
  if (to < 0 || to >= items.value.length) return
  await move(item, to)
  await nextTick()
  document.querySelector<HTMLElement>(`[data-drag-handle="${item.id}"]`)?.focus()
}
async function remove(item: TemplateItemRow) {
  try {
    await $api(`/api/productions/templates/${encodeURIComponent(id.value)}/items/${item.id}` as string, { method: 'DELETE' })
    offer(t('productions.templates.removed', { title: item.title }))
    await refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}

const renaming = ref(false)
async function rename(name: string) {
  await $api(`/api/productions/templates/${encodeURIComponent(id.value)}` as string, { method: 'PATCH', body: { name } })
  toast.add({ title: t('productions.templates.renamed', { name }), color: 'success' })
  await refresh()
}

const editing = ref<TemplateItemRow | null>(null)
const dialog = ref(false)
function edit(item: TemplateItemRow | null) {
  editing.value = item
  dialog.value = true
}
const actions = (item: TemplateItemRow, i: number): DropdownMenuItem[][] => [
  [
    { label: t('productions.tasks.edit-short'), icon: 'i-lucide-pencil', onSelect: () => edit(item) },
    { label: t('productions.templates.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move(item, i - 1) },
    { label: t('productions.templates.move-down'), icon: 'i-lucide-arrow-down', disabled: i === items.value.length - 1, onSelect: () => move(item, i + 1) },
  ],
  [{ label: t('productions.templates.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove(item) }],
]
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
        :title="d.template.name"
        :trail="[{ label: t('productions.navigation.templates.label'), to: '/admin/modules/productions/templates' }]"
      >
        <template #primary>
          <PageActions
            :actions="[{ label: t('productions.templates.new-item'), icon: 'i-lucide-plus', onSelect: () => edit(null) }]"
            :menu="[{ label: t('productions.templates.rename'), icon: 'i-lucide-pencil', onSelect: () => { renaming = true } }]"
          />
        </template>
        <div class="space-y-6">
          <PageSection :title="t('productions.templates.settings')">
            <UFormField
              :label="t('productions.templates.default-kind')"
              :help="t('productions.templates.default-kind-help')"
              name="defaultForKind"
            >
              <USelect
                :model-value="d.template.defaultForKind"
                :items="kinds"
                class="sm:w-72"
                @update:model-value="v => patch({ defaultForKind: v }, t('productions.templates.saved'))"
              />
            </UFormField>
          </PageSection>
          <PageSection
            :title="t('productions.templates.items-title')"
            :description="t('productions.templates.items-help')"
          >
            <EmptyState
              v-if="!items.length"
              icon="i-lucide-list-checks"
              :title="t('productions.templates.no-items')"
            />
            <template v-else>
              <p
                :id="`productions-template-order-help-${d.template.id}`"
                class="sr-only"
              >
                {{ t('productions.templates.order-help') }}
              </p>
              <SortableList
                :label="t('productions.templates.items-title')"
                flush
                @reorder="onReorder"
              >
                <SortableRow
                  v-for="(item, i) in items"
                  :id="item.id"
                  :key="item.id"
                  :index="i"
                  :name="item.title"
                  :description="describe(item)"
                >
                  <template #leading>
                    <IconButton
                      :data-drag-handle="item.id"
                      icon="i-lucide-grip-vertical"
                      size="sm"
                      class="cursor-grab touch-none"
                      :label="t('productions.templates.order-handle', { title: item.title })"
                      :aria-describedby="`productions-template-order-help-${d.template.id}`"
                      @keydown="onHandleKey($event, item, i)"
                    />
                  </template>
                  <UBadge
                    v-if="item.kind === 'milestone'"
                    :label="t('productions.tasks.kind-milestone')"
                    color="neutral"
                    variant="subtle"
                  />
                  <RowActions
                    :items="actions(item, i)"
                    :label="t('productions.tasks.actions', { title: item.title })"
                  />
                </SortableRow>
              </SortableList>
            </template>
          </PageSection>
        </div>
      </PageFrame>
      <ProductionsTemplateNameDialog
        v-model:open="renaming"
        :title="t('productions.templates.rename')"
        :submit-label="t('productions.templates.rename-save')"
        :name="d.template.name"
        :save="rename"
      />
      <ProductionsTemplateItemDialog
        v-model:open="dialog"
        :template-id="d.template.id"
        :item="editing"
        :positions="positions"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
