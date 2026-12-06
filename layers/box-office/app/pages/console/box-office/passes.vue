<!-- Passes (BO-64; mock-up approved by Matt 2026-11-18): make a pass, say what it covers, give it its
     own prices and put it on sale. A pass gives one entry at each performance it covers and is not
     tied to ticket types. Rarely changed choices sit under More options; retired passes fold away. -->
<script setup lang="ts">
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const { money } = await useMoney()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<PassTypeListing>('/api/box-office/pass-types', { key: 'box-office:pass-types' })

const active = computed(() => (data.value?.rows ?? []).filter(p => p.active))
const retired = computed(() => (data.value?.rows ?? []).filter(p => !p.active))
const retiredOpen = ref(false)
const productionItems = computed(() => (data.value?.productions ?? []).map(p => ({ value: p.id, label: p.title })))
const seasonItems = computed(() => (data.value?.seasons ?? []).map(s => ({ value: s.id, label: s.name })))
const whoItems = computed(() => data.value?.requirementOptions ?? [])
const insteadItems = computed(() => data.value?.ticketTypes ?? [])
const perShowItems = computed(() => (['once', 'any'] as const).map(value => ({ value, label: t(`box-office.passes.per-show.${value}`), description: t(`box-office.passes.per-show.${value}-help`) })))
const holderItems = computed(() => (['auto', 'named', 'open'] as const).map(value => ({ value, label: t(`box-office.passes.holder.${value}`) })))
const channelItems = computed(() => (['all', 'desk', 'online'] as const).map(value => ({ value, label: t(`box-office.passes.channel.${value}`) })))

function describe(p: PassTypeRow) {
  const covers = p.covers === 'productions'
    ? t('box-office.passes.words.shows', { count: p.productionIds.length })
    : p.covers === 'season'
      ? t('box-office.passes.words.season', { season: data.value?.seasons.find(s => s.id === p.seasonId)?.name ?? '' })
      : t('box-office.passes.words.dates', { from: day(p.coversFrom ?? 0), until: day(p.coversUntil ?? 0) })
  return [
    covers,
    t(`box-office.passes.words.${p.perShow}`),
    p.uses !== null ? t('box-office.passes.words.uses', { count: p.uses }) : null,
    p.prices.filter(price => price.active).map(price => t('box-office.passes.words.price', { name: price.name, amount: money(price.amountMinor) })).join(', '),
    p.held ? t('box-office.passes.words.held', { count: p.held }) : null,
    p.unpaid ? t('box-office.passes.words.unpaid', { count: p.unpaid }) : null,
  ].filter(Boolean).join(' · ')
}

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function run<T>(fn: () => Promise<T>, done: string, undo?: (result: T) => Promise<unknown>, onRefusal = refusal) {
  onRefusal.value = null
  try {
    const result = await fn()
    await refresh()
    offer(done, undo && (async () => {
      await undo(result)
      await refresh()
    }))
    return true
  }
  catch (e) {
    onRefusal.value = toRefusal(e)
    return false
  }
}

const form = ref<PassTypeForm>(blankPassType())
const editing = ref(false)
const editId = ref<string | null>(null)
const moreOpen = ref(false)
const formRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const passForm = useFormRef('passForm')
function open(p?: PassTypeRow) {
  editId.value = p?.id ?? null
  form.value = p ? passTypeAsForm(p) : blankPassType()
  moreOpen.value = passTypeUnusual(form.value)
  formRefusal.value = null
  editing.value = true
}

const url = (id: string) => `/api/box-office/pass-types/${encodeURIComponent(id)}`
const setState = (id: string, body: { active?: boolean, onSale?: boolean }) => $api(`${url(id)}/state`, { method: 'POST', body })
async function save() {
  const body = passTypeBody(form.value)
  const id = editId.value
  const ok = id
    ? await run(() => $api(url(id), { method: 'PUT', body }), t('box-office.passes.saved', { name: body.name }), undefined, formRefusal)
    : await run(() => $api<{ id: string }>('/api/box-office/pass-types', { method: 'POST', body }), t('box-office.passes.added', { name: body.name }), made => setState(made.id, { active: false }), formRefusal)
  if (ok) editing.value = false
}
const setActive = (p: PassTypeRow, on: boolean) => run(() => setState(p.id, { active: on }), t(on ? 'box-office.passes.restored' : 'box-office.passes.retired', { name: p.name }), () => setState(p.id, { active: !on }))
const setOnSale = (p: PassTypeRow, on: boolean) => run(() => setState(p.id, { onSale: on }), t(on ? 'box-office.passes.on-sale' : 'box-office.passes.off-sale', { name: p.name }), () => setState(p.id, { onSale: !on }))
const holdersOf = ref<PassTypeRow | null>(null)
// A pass on a person's or an order's page links here with ?holders=<pass type>, to open its holders.
const route = useRoute()
watch(() => [route.query.holders, data.value] as const, ([wanted, listing]) => {
  const found = typeof wanted === 'string' ? listing?.rows.find(p => p.id === wanted) : undefined
  if (found) holdersOf.value = found
}, { immediate: true })
const actions = (p: PassTypeRow) => [[
  { label: t('box-office.passes.holders.open'), icon: 'i-lucide-users-round', onSelect: () => { holdersOf.value = p } },
  { label: t('box-office.passes.edit'), icon: 'i-lucide-pencil', onSelect: () => open(p) },
  ...(p.active
    ? [p.onSale
        ? { label: t('box-office.passes.take-off-sale'), icon: 'i-lucide-pause', onSelect: () => setOnSale(p, false) }
        : { label: t('box-office.passes.put-on-sale'), icon: 'i-lucide-play', onSelect: () => setOnSale(p, true) }]
    : []),
  p.active
    ? { label: t('box-office.passes.retire'), icon: 'i-lucide-archive', onSelect: () => setActive(p, false) }
    : { label: t('box-office.passes.restore'), icon: 'i-lucide-archive-restore', onSelect: () => setActive(p, true) },
]]
</script>

<template>
  <PageFrame
    :title="t('box-office.navigation.passes.label')"
    :description="t('box-office.passes.description')"
  >
    <template #primary>
      <UButton
        :label="t('box-office.passes.new')"
        icon="i-lucide-plus"
        @click="open()"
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
          v-if="!editing"
          :refusal="refusal"
        />
        <EmptyState
          v-if="!data?.rows.length"
          :title="t('box-office.passes.empty.title')"
          :description="t('box-office.passes.empty.description')"
          icon="i-lucide-id-card"
        />
        <RecordList
          v-if="active.length"
          :label="t('box-office.navigation.passes.label')"
        >
          <RecordListItem
            v-for="p in active"
            :key="p.id"
            :name="p.name"
            :description="describe(p)"
          >
            <StatusBadge
              :tone="p.onSale ? 'success' : 'neutral'"
              :label="t(p.onSale ? 'box-office.passes.badge.on-sale' : 'box-office.passes.badge.off-sale')"
            />
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-users-round"
              :label="t('box-office.passes.holders.button', { count: p.held })"
              @click="holdersOf = p"
            />
            <RowActions
              :items="actions(p)"
              :label="t('box-office.passes.actions', { name: p.name })"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          v-model:open="retiredOpen"
          :label="t('box-office.passes.retired-heading')"
          :count="retired.length"
        >
          <RecordList :label="t('box-office.passes.retired-heading')">
            <RecordListItem
              v-for="p in retired"
              :key="p.id"
              :name="p.name"
              :description="describe(p)"
              muted
            >
              <RowActions
                :items="actions(p)"
                :label="t('box-office.passes.actions', { name: p.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>

    <UModal
      v-model:open="editing"
      :title="editId ? t('box-office.passes.edit-title') : t('box-office.passes.new')"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <UForm
          id="pass-form"
          ref="passForm"
          :state="form"
          :validate="passTypeErrors"
          class="space-y-5"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="formRefusal" />
          <BoxOfficePassWhat
            v-model="form"
            :productions="productionItems"
            :seasons="seasonItems"
          />

          <UFormField
            :label="t('box-office.passes.section.prices')"
            :help="t('box-office.passes.field.prices-help')"
          >
            <BoxOfficePassPrices
              v-model="form.prices"
              :who="whoItems"
              :instead="insteadItems"
            />
          </UFormField>

          <UFormField
            :label="t('box-office.passes.field.per-show')"
            name="perShow"
          >
            <URadioGroup
              v-model="form.perShow"
              :items="perShowItems"
            />
          </UFormField>
          <UFormField name="onSale">
            <USwitch
              v-model="form.onSale"
              :label="t('box-office.passes.field.on-sale')"
            />
          </UFormField>

          <UCollapsible v-model:open="moreOpen">
            <UButton
              color="neutral"
              variant="link"
              :icon="moreOpen ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
              :label="t('box-office.passes.more')"
              class="px-0"
            />
            <template #content>
              <div class="space-y-5 pt-4">
                <UFormField
                  :label="t('box-office.passes.field.uses')"
                  :help="t('box-office.passes.field.uses-help')"
                  name="uses"
                >
                  <FieldNumber
                    :model-value="form.uses ?? undefined"
                    :min="1"
                    @update:model-value="form.uses = $event ?? null"
                  />
                </UFormField>
                <UFormField
                  :label="t('box-office.passes.field.holder')"
                  name="holder"
                >
                  <USelect
                    v-model="form.holder"
                    :items="holderItems"
                  />
                </UFormField>
                <UFormField name="reserveUnpaid">
                  <UCheckbox
                    v-model="form.reserveUnpaid"
                    :label="t('box-office.passes.field.reserve-unpaid')"
                    :description="t('box-office.passes.field.reserve-unpaid-help')"
                  />
                </UFormField>
                <UFormField name="bookAhead">
                  <UCheckbox
                    v-model="form.bookAhead"
                    :label="t('box-office.passes.field.book-ahead')"
                    :description="t('box-office.passes.field.book-ahead-help')"
                  />
                </UFormField>
                <UFormField name="recheck">
                  <UCheckbox
                    v-model="form.recheck"
                    :label="t('box-office.passes.field.recheck')"
                    :description="t('box-office.passes.field.recheck-help')"
                  />
                </UFormField>
                <UFormField
                  :label="t('box-office.passes.field.channel')"
                  name="channel"
                >
                  <USelect
                    v-model="form.channel"
                    :items="channelItems"
                    class="w-72"
                  />
                </UFormField>
                <div class="flex flex-wrap gap-4">
                  <UFormField
                    :label="t('box-office.passes.field.sale-from')"
                    :help="t('box-office.passes.field.sale-help')"
                    name="saleFrom"
                  >
                    <FieldDateTime v-model="form.saleFrom" />
                  </UFormField>
                  <UFormField
                    :label="t('box-office.passes.field.sale-until')"
                    name="saleUntil"
                  >
                    <FieldDateTime v-model="form.saleUntil" />
                  </UFormField>
                </div>
                <div
                  v-if="form.covers !== 'dates'"
                  class="flex flex-wrap gap-4"
                >
                  <UFormField
                    :label="t('box-office.passes.field.covers-from')"
                    :help="t('box-office.passes.field.covers-window-help')"
                    name="coversFrom"
                  >
                    <FieldDateTime v-model="form.coversFrom" />
                  </UFormField>
                  <UFormField
                    :label="t('box-office.passes.field.covers-until')"
                    name="coversUntil"
                  >
                    <FieldDateTime v-model="form.coversUntil" />
                  </UFormField>
                </div>
              </div>
            </template>
          </UCollapsible>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="pass-form"
          :loading="passForm?.loading"
          :label="t('box-office.passes.save')"
        />
      </template>
    </UModal>
    <BoxOfficePassHolders
      :pass="holdersOf"
      @close="holdersOf = null"
      @changed="refresh()"
    />
  </PageFrame>
</template>
