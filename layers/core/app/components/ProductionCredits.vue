<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { watchDebounced } from '@vueuse/core'

// A production's credits (C-09): who made the show, by section, each with a printed name and a role,
// linked to a person's account or not. Credits are dragged into order within their section. A linked person
// is told, and may change who sees their own credit from their account. Given a performance, it lists
// the credits for that date only (C-61), each for the whole performance or for one act in its line-up.
type Visibility = 'public' | 'members' | 'hidden'
interface Credit {
  id: string
  accountId: string | null
  accountLabel: string | null
  creditedName: string
  role: string
  sectionTermId: string
  visibility: Visibility
  sort: number
  lineUpId?: string | null
}
interface Section { id: string, label: string, retired: boolean }
interface Person { id: string, label: string }

const props = defineProps<{ productionId: string, creditsPublic: boolean, performanceId?: string, acts?: { id: string, name: string }[] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const base = computed(() => `/api/core/productions/${props.productionId}/credits`)
const { data, status, error, refresh } = await useAPI<{ credits: Credit[], sections: Section[] }>(base, {
  key: `core:production:${props.productionId}:credits${props.performanceId ? `:${props.performanceId}` : ''}`,
  query: props.performanceId ? { performanceId: props.performanceId } : undefined,
})
const actName = (c: Credit) => c.lineUpId ? props.acts?.find(a => a.id === c.lineUpId)?.name ?? t('core.production-credits.act-gone') : null
const WHOLE = '' // the act select's value for a credit for the whole performance
const actItems = computed(() => [{ value: WHOLE, label: t('core.production-credits.whole') }, ...(props.acts ?? []).map(a => ({ value: a.id, label: a.name }))])
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const VISIBILITY = computed(() => (['public', 'members', 'hidden'] as const).map(value => ({ value, label: t(`core.production-credits.visibility.${value}`) })))
const TONES = { public: 'success', members: 'info', hidden: 'neutral' } as const
const visibilityLabel = (v: Visibility) => t(`core.production-credits.visibility.${v}`)

/** The sections in the vocabulary's order, each with its credits; a retired section shows while it has some. */
const grouped = computed(() => (data.value?.sections ?? [])
  .map(s => ({ ...s, credits: (data.value?.credits ?? []).filter(c => c.sectionTermId === s.id) }))
  .filter(s => !s.retired || s.credits.length))
const sectionItems = computed(() => (data.value?.sections ?? []).filter(s => !s.retired || s.id === form.value.sectionTermId).map(s => ({ value: s.id, label: s.label })))

async function act(fn: () => Promise<unknown>, done?: string) {
  refusal.value = null
  try {
    await fn()
    await refresh()
    if (done) toast.add({ title: done, color: 'success' })
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return false
  }
}

// Adding and editing
const creditForm = useFormRef('creditForm')
const open = ref(false)
const editing = ref<Credit | null>(null)
const form = ref({ creditedName: '', role: '', sectionTermId: '', visibility: 'public' as Visibility, person: undefined as Person | undefined, act: WHOLE })
function start(credit?: Credit, sectionTermId?: string) {
  editing.value = credit ?? null
  refusal.value = null
  form.value = credit
    ? { creditedName: credit.creditedName, role: credit.role, sectionTermId: credit.sectionTermId, visibility: credit.visibility, person: credit.accountId ? { id: credit.accountId, label: credit.accountLabel ?? t('core.production-credits.unnamed') } : undefined, act: credit.lineUpId ?? WHOLE }
    : { creditedName: '', role: '', sectionTermId: sectionTermId ?? sectionItems.value[0]?.value ?? '', visibility: 'public', person: undefined, act: WHOLE }
  open.value = true
}

// The person picker searches as the editor types. Someone who may not search people can still enter
// a printed name; the credit is simply not linked.
const search = ref('')
const people = ref<Person[]>([])
const searching = ref(false)
watchDebounced(search, async (q) => {
  if (q.trim().length < 2) {
    people.value = []
    return
  }
  searching.value = true
  try {
    people.value = (await $api<{ people: Person[] }>('/api/core/accounts', { query: { q } })).people
  }
  catch {
    people.value = []
  }
  finally {
    searching.value = false
  }
}, { debounce: 250 }) // not-policy: typing pause before a search
const personItems = computed(() => {
  const picked = form.value.person
  return picked && !people.value.some(p => p.id === picked.id) ? [picked, ...people.value] : people.value
})
watch(() => form.value.person, (p) => {
  if (p && !form.value.creditedName.trim()) form.value.creditedName = p.label
})

async function save() {
  const body = {
    creditedName: form.value.creditedName,
    role: form.value.role,
    sectionTermId: form.value.sectionTermId,
    visibility: form.value.visibility,
    accountId: form.value.person?.id ?? null,
  }
  const scope = form.value.act ? { lineUpId: form.value.act } : { performanceId: props.performanceId ?? null }
  const ok = editing.value
    ? await act(() => $api<{ id: string }>(`${base.value}/${editing.value!.id}` as string, { method: 'PATCH', body }), t('core.production-credits.saved'))
    : await act(() => $api<{ id: string }>(base.value as string, { method: 'POST', body: { ...body, ...scope } }), t('core.production-credits.added'))
  if (ok) open.value = false
}

async function remove(credit: Credit) {
  if (!await confirm({ verb: t('core.production-credits.remove'), thing: `${credit.creditedName}, ${credit.role}`, consequence: t('core.production-credits.remove.consequence'), button: t('core.production-credits.remove.button') })) return
  await act(() => $api<{ id: string }>(`${base.value}/${credit.id}` as string, { method: 'DELETE', body: {} }), t('core.production-credits.removed'))
}

// A credit moves within its section: dragged by its handle, with the arrow keys on the handle, or
// from its menu. The list is put in the new order at once and the saved order follows.
type Grouped = { id: string, credits: Credit[] }
const moved = ref('')
async function place(section: Grouped, from: number, to: number) {
  if (to < 0 || to >= section.credits.length || from === to) return
  const ids = section.credits.map(c => c.id)
  const [id] = ids.splice(from, 1)
  ids.splice(to, 0, id!)
  const credit = section.credits[from]!
  if (data.value) {
    const rest = data.value.credits.filter(c => c.sectionTermId !== section.id)
    data.value = { ...data.value, credits: [...rest, ...ids.map(i => section.credits.find(c => c.id === i)!)] }
  }
  const ok = await act(() => $api<{ id: string }>(`${base.value}/order` as string, { method: 'PUT', body: { sectionTermId: section.id, ids, performanceId: props.performanceId ?? null } }))
  if (ok) moved.value = t('core.production-credits.moved', { name: credit.creditedName, place: to + 1, count: ids.length })
  else await refresh()
}
function onHandleKey(event: KeyboardEvent, section: Grouped, index: number): Promise<void> | undefined {
  const by = handleKeyMove(event)
  if (!by) return
  event.preventDefault()
  const id = section.credits[index]!.id
  return moveKeepingFocus(id, () => place(section, index, index + by))
}
function actions(section: Grouped, c: Credit, i: number): DropdownMenuItem[][] {
  return [
    [{ label: t('core.production-credits.edit'), icon: 'i-lucide-pencil', onSelect: () => start(c) }],
    [
      { label: t('core.production-credits.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => { void place(section, i, i - 1) } },
      { label: t('core.production-credits.move-down'), icon: 'i-lucide-arrow-down', disabled: i === section.credits.length - 1, onSelect: () => { void place(section, i, i + 1) } },
    ],
    [{ label: t('core.production-credits.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove(c) } }],
  ]
}
</script>

<template>
  <PageSection
    :title="performanceId ? t('core.production-credits.title.date') : t('core.production-credits.title')"
    :description="performanceId ? t('core.production-credits.description.date') : t('core.production-credits.description')"
  >
    <template #actions>
      <UButton
        :label="t('core.production-credits.add')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        :disabled="!sectionItems.length"
        @click="start()"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <RefusalNotice
          v-if="!open"
          :refusal="refusal"
        />
        <UAlert
          v-if="!props.creditsPublic && data?.credits.length"
          color="neutral"
          icon="i-lucide-eye-off"
          :title="t('core.production-credits.not-public')"
        />
        <EmptyState
          v-if="data && !data.credits.length"
          icon="i-lucide-scroll-text"
          :title="t('core.production-credits.empty')"
          :description="performanceId ? t('core.production-credits.empty.date') : t('core.production-credits.empty.description')"
        />
        <section
          v-for="section in grouped.filter(s => s.credits.length)"
          :key="section.id"
          :aria-labelledby="`credits-${section.id}`"
          class="space-y-2"
        >
          <h3
            :id="`credits-${section.id}`"
            class="font-medium text-highlighted"
          >
            {{ section.label }}
          </h3>
          <SortableList
            :label="section.label"
            @reorder="({ from, to }) => place(section, from, to)"
          >
            <SortableRow
              v-for="(c, i) in section.credits"
              :id="c.id"
              :key="c.id"
              :index="i"
              :icon="c.accountId ? 'i-lucide-user-round-check' : 'i-lucide-user-round'"
              :name="`${c.creditedName}, ${c.role}`"
              :description="[actName(c) && t('core.production-credits.for-act', { act: actName(c)! }), c.accountId ? t('core.production-credits.linked', { name: c.accountLabel ?? t('core.production-credits.an-account') }) : t('core.production-credits.not-linked')].filter(Boolean).join(' · ')"
            >
              <template #leading>
                <IconButton
                  v-if="section.credits.length > 1"
                  :data-drag-handle="c.id"
                  icon="i-lucide-grip-vertical"
                  size="sm"
                  class="cursor-grab touch-none"
                  :label="t('core.production-credits.drag', { name: c.creditedName })"
                  aria-describedby="credits-order-help"
                  @keydown="onHandleKey($event, section, i)"
                />
              </template>
              <StatusBadge
                v-if="c.visibility !== 'public'"
                :tone="TONES[c.visibility]"
                :label="visibilityLabel(c.visibility)"
              />
              <RowActions
                :items="actions(section, c, i)"
                :label="t('core.production-credits.actions', { name: c.creditedName })"
              />
            </SortableRow>
          </SortableList>
        </section>
        <span
          id="credits-order-help"
          class="sr-only"
        >{{ t('core.production-credits.order-help') }}</span>
        <span
          class="sr-only"
          aria-live="polite"
        >{{ moved }}</span>
      </div>
    </DataBoundary>

    <UModal
      v-model:open="open"
      :title="editing ? t('core.production-credits.edit-title') : t('core.production-credits.add')"
      :description="t('core.production-credits.form-description')"
    >
      <template #body>
        <UForm
          id="credit-form"
          ref="creditForm"
          :state="form"
          :validate="() => needs({ creditedName: form.creditedName, role: form.role, sectionTermId: form.sectionTermId })"
          class="space-y-4"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            v-if="performanceId && acts?.length"
            :label="t('core.production-credits.for')"
            :help="editing ? t('core.production-credits.for.help') : undefined"
          >
            <USelect
              v-model="form.act"
              :items="actItems"
              :disabled="!!editing"
            />
          </UFormField>
          <UFormField
            :label="t('core.production-credits.person')"
            :help="t('core.production-credits.person.help')"
          >
            <UInputMenu
              v-model="form.person"
              v-model:search-term="search"
              :items="personItems"
              :loading="searching"
              ignore-filter
              :placeholder="t('core.production-credits.person.placeholder')"
              class="w-full"
            />
          </UFormField>
          <UFormField
            name="creditedName"
            :label="t('core.production-credits.printed-name')"
            required
          >
            <UInput
              v-model="form.creditedName"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="role"
            :label="t('core.production-credits.role')"
            :help="t('core.production-credits.role.help')"
            required
          >
            <UInput
              v-model="form.role"
              maxlength="120"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              name="sectionTermId"
              :label="t('core.production-credits.section')"
            >
              <USelect
                v-model="form.sectionTermId"
                :items="sectionItems"
              />
            </UFormField>
            <UFormField :label="t('core.production-credits.who-sees')">
              <USelect
                v-model="form.visibility"
                :items="VISIBILITY"
              />
            </UFormField>
          </div>
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            :label="t('core.production-credits.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />
          <UButton
            type="submit"
            form="credit-form"
            :loading="creditForm?.loading"
            :label="editing ? t('core.production-credits.save') : t('core.production-credits.add')"
          />
        </div>
      </template>
    </UModal>
  </PageSection>
</template>
