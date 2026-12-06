<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { parseTime } from '@internationalized/date'

// One performance's line-up (C-61): the acts in running order, each one of the theatre's productions
// or simply a name, with an optional set time inside the performance and a length. Acts are dragged
// into order, or moved from the keyboard or their menu. Below, the credits for this date only.
interface Item {
  id: string
  productionId: string | null
  name: string
  note: string | null
  startsAt: number | null
  minutes: number | null
  announced: boolean
  production: { id: string, slug: string, title: string } | null
}
interface Choice { id: string, label: string }

const props = defineProps<{ productionId: string, creditsPublic: boolean, performance: { id: string, startsAt: number, endsAt: number } }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const dates = useDates()
const { toRefusal, fieldErrors } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const base = computed(() => `/api/core/performances/${props.performance.id}/line-up`)
const { data, status, error, refresh } = await useAPI<{ items: Item[] }>(base, { key: `core:performance:${props.performance.id}:line-up` })
const items = computed(() => data.value?.items ?? [])
const acts = computed(() => items.value.map(i => ({ id: i.id, name: i.name })))
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function act(fn: () => Promise<unknown>, done?: string, form?: { setErrors: (errors: { name: string, message: string }[]) => void } | null) {
  refusal.value = null
  try {
    await fn()
    await refresh()
    emit('changed')
    if (done) toast.add({ title: done, color: 'success' })
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    form?.setErrors(fieldErrors(refusal.value))
    return false
  }
}

const describe = (i: Item) => [
  i.startsAt !== null ? t('core.line-up.on-at', { time: dates.time(i.startsAt) }) : null,
  i.minutes ? t('core.line-up.minutes', { minutes: i.minutes }) : null,
  i.production ? t('core.line-up.own-production') : null,
  i.note,
].filter(Boolean).join(' · ') || undefined

// Adding and editing an act. A set time is a time of day; one earlier than the performance's start
// falls after midnight, on the show night's second calendar day.
const open = ref(false)
const editing = ref<Item | null>(null)
const form = ref({ production: undefined as Choice | undefined, name: '', note: '', time: '', seconds: undefined as number | null | undefined, announced: true })
const formRef = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('lineUpForm')
function start(item?: Item) {
  editing.value = item ?? null
  refusal.value = null
  form.value = item
    ? { production: item.production ? { id: item.production.id, label: item.production.title } : undefined, name: item.name, note: item.note ?? '', time: item.startsAt !== null ? dates.toLocal(item.startsAt).slice(11) : '', seconds: item.minutes ? item.minutes * 60 : undefined, announced: item.announced }
    : { production: undefined, name: '', note: '', time: '', seconds: undefined, announced: true }
  open.value = true
}
function localStart(time: string): string | null {
  if (!time) return null
  const [day, from] = [dates.toLocal(props.performance.startsAt).slice(0, 10), dates.toLocal(props.performance.startsAt).slice(11)] // not-policy: YYYY-MM-DD and HH:mm
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) // not-policy: a day in milliseconds; YYYY-MM-DD
  return `${time < from ? next : day}T${time}`
}
const timeValue = (value: string) => {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}

const { search, found, searching } = useProductionSearch({ keep: id => id !== props.productionId })
const productionItems = computed(() => {
  const picked = form.value.production
  return picked && !found.value.some(p => p.id === picked.id) ? [picked, ...found.value] : found.value
})
watch(() => form.value.production, (p) => {
  if (p && !form.value.name.trim()) form.value.name = p.label
})

async function save() {
  const body = {
    name: form.value.name.trim() || undefined,
    note: form.value.note.trim() || null,
    startsAt: localStart(form.value.time),
    minutes: form.value.seconds ? Math.round(form.value.seconds / 60) : null, // not-policy: seconds in a minute
    announced: form.value.announced,
  }
  const ok = editing.value
    ? await act(() => $api(`${base.value}/${editing.value!.id}` as string, { method: 'PATCH', body }), t('core.line-up.saved'), formRef.value)
    : await act(() => $api(base.value as string, { method: 'POST', body: { ...body, productionId: form.value.production?.id ?? null } }), t('core.line-up.added'), formRef.value)
  if (ok) open.value = false
}

async function remove(item: Item) {
  if (!await confirm({ verb: t('core.line-up.remove'), thing: item.name, consequence: t('core.line-up.remove-consequence'), button: t('core.line-up.remove-button') })) return
  if (await act(() => $api(`${base.value}/${item.id}` as string, { method: 'DELETE', body: {} }), t('core.line-up.removed'))) await refreshNuxtData(`core:production:${props.productionId}:credits:${props.performance.id}`)
}

// Order: the list is redrawn at once and the saved order follows.
const moved = ref('')
async function place(from: number, to: number) {
  if (to < 0 || to >= items.value.length || from === to) return
  const list = [...items.value]
  const [item] = list.splice(from, 1)
  list.splice(to, 0, item!)
  if (data.value) data.value = { items: list }
  const after = to === 0 ? null : list[to - 1]!.id
  const ok = await act(() => $api(`${base.value}/${item!.id}/move` as string, { method: 'PUT', body: { after } }))
  if (ok) moved.value = t('core.line-up.moved', { name: item!.name, place: to + 1, total: list.length })
}
function onHandleKey(event: KeyboardEvent, index: number): Promise<void> | undefined {
  const by = handleKeyMove(event)
  if (!by) return
  event.preventDefault()
  const id = items.value[index]!.id
  return moveKeepingFocus(id, () => place(index, index + by))
}
const actions = (item: Item, i: number): DropdownMenuItem[][] => [
  [{ label: t('core.line-up.edit'), icon: 'i-lucide-pencil', onSelect: () => start(item) }],
  [
    { label: t('core.line-up.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => { void place(i, i - 1) } },
    { label: t('core.line-up.move-down'), icon: 'i-lucide-arrow-down', disabled: i === items.value.length - 1, onSelect: () => { void place(i, i + 1) } },
  ],
  [{ label: t('core.line-up.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove(item) } }],
]
</script>

<template>
  <div class="space-y-6">
    <PageSection
      :title="t('core.line-up.title')"
      :description="t('core.line-up.description')"
    >
      <template #actions>
        <UButton
          :label="t('core.line-up.add')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          @click="start()"
        />
      </template>
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <div class="space-y-3">
          <RefusalNotice
            v-if="!open"
            :refusal="refusal"
          />
          <EmptyState
            v-if="!items.length"
            icon="i-lucide-list-ordered"
            :title="t('core.line-up.empty')"
            :description="t('core.line-up.empty-description')"
          />
          <SortableList
            v-else
            :label="t('core.line-up.title')"
            @reorder="({ from, to }) => place(from, to)"
          >
            <SortableRow
              v-for="(item, i) in items"
              :id="item.id"
              :key="item.id"
              :index="i"
              :icon="item.production ? 'i-lucide-theater' : 'i-lucide-mic-vocal'"
              :name="item.name"
              :description="describe(item)"
              :muted="!item.announced"
            >
              <template #leading>
                <IconButton
                  v-if="items.length > 1"
                  :data-drag-handle="item.id"
                  icon="i-lucide-grip-vertical"
                  size="sm"
                  class="cursor-grab touch-none"
                  :label="t('core.line-up.drag', { name: item.name })"
                  aria-describedby="line-up-order-help"
                  @keydown="onHandleKey($event, i)"
                />
              </template>
              <StatusBadge
                v-if="!item.announced"
                tone="neutral"
                :label="t('core.line-up.not-announced')"
              />
              <RowActions
                :items="actions(item, i)"
                :label="t('core.line-up.actions-for', { name: item.name })"
              />
            </SortableRow>
          </SortableList>
          <span
            id="line-up-order-help"
            class="sr-only"
          >{{ t('core.line-up.order-help') }}</span>
          <span
            class="sr-only"
            aria-live="polite"
          >{{ moved }}</span>
        </div>
      </DataBoundary>
    </PageSection>

    <ProductionCredits
      :production-id="productionId"
      :credits-public="creditsPublic"
      :performance-id="performance.id"
      :acts="acts"
    />

    <UModal
      v-model:open="open"
      :title="editing ? t('core.line-up.edit-act') : t('core.line-up.add')"
      :description="t('core.line-up.at-performance', { day: dates.dayNamed(performance.startsAt), from: dates.time(performance.startsAt), to: dates.time(performance.endsAt) })"
    >
      <template #body>
        <UForm
          id="line-up-form"
          ref="lineUpForm"
          :state="form"
          :validate="() => needs({ name: form.name || form.production?.label })"
          class="space-y-4"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            v-if="!editing"
            :label="t('core.line-up.production')"
            :help="t('core.line-up.production-help')"
          >
            <UInputMenu
              v-model="form.production"
              v-model:search-term="search"
              :items="productionItems"
              :loading="searching"
              ignore-filter
              :placeholder="t('core.line-up.search-productions')"
              class="w-full"
            />
          </UFormField>
          <UFormField
            name="name"
            :label="t('core.line-up.name')"
            :help="t('core.line-up.name-help')"
            required
          >
            <UInput
              v-model="form.name"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="note"
            :label="t('core.line-up.note')"
            :help="t('core.line-up.note-help')"
          >
            <UInput
              v-model="form.note"
              maxlength="200"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              name="startsAt"
              :label="t('core.line-up.set-time')"
              :help="t('core.line-up.set-time-help')"
            >
              <UInputTime
                :model-value="timeValue(form.time)"
                :hour-cycle="24"
                @update:model-value="form.time = $event ? String($event).slice(0, 5) : ''"
              />
            </UFormField>
            <UFormField
              name="minutes"
              :label="t('core.line-up.length')"
              :help="t('core.line-up.optional')"
            >
              <DurationInput
                v-model="form.seconds"
                min="1m"
                max="10h"
                :units="['hour', 'minute']"
                :label="t('core.line-up.length')"
              />
            </UFormField>
          </div>
          <UCheckbox
            v-model="form.announced"
            :label="t('core.line-up.announce')"
            :description="t('core.line-up.announce-help')"
          />
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            :label="t('core.line-up.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />
          <UButton
            type="submit"
            form="line-up-form"
            :label="editing ? t('core.line-up.save-act') : t('core.line-up.add')"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
