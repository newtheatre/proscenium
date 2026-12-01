<!-- One promotion, new or being changed (the unified promotions design), as a page in three parts:
     what it does, who gets it and when, and its limits. What it can apply to comes from the selling
     modules switched on, each with its own pickers. Saving returns to the list, where Undo is offered. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'

type Effect = 'percent_off' | 'amount_off' | 'set_price' | 'multi_buy' | 'basket_amount_off'
type Trigger = 'automatic' | 'code' | 'staff'
type Channel = 'all' | 'online' | 'till'
interface Code { id: string, code: string, maxUses: number | null, used: number, active: boolean, note: string | null }
interface Target { role: 'applies' | 'requires', kind: string, scope: PromotionScope, quantity: number, words: string | null }
interface Promotion {
  id: string
  name: string
  label: string
  trigger: Trigger
  effect: Effect
  value: number
  buyQuantity: number | null
  freeQuantity: number | null
  channel: Channel
  validFrom: number | null
  validUntil: number | null
  schedule: Window[] | null
  minSpendMinor: number | null
  maxUses: number | null
  used: number
  countBy: 'item' | 'sale'
  maxPerSale: number | null
  requirementRefs: string[]
  maxPerPerson: number | null
  combines: boolean
  notWithRequirements: boolean
  needsReason: boolean
  active: boolean
  note: string | null
  codes: Code[]
  batches: PromotionCodeBatch[]
  targets: Target[]
}
interface Listing { rows: Promotion[], kinds: PromotionKind[], requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const { requirementItems } = useRequirementChoices()
const { data, status, error, refresh } = await useAPI<Listing>('/api/promotions', { key: 'promotions:list' })

const LIST = '/console/promotions'
// The address of a new promotion ends in `new`; any other is a promotion's id.
const id = computed(() => String(route.params.id))
const existing = computed(() => (id.value === 'new' ? undefined : data.value?.rows.find(p => p.id === id.value)))
const missing = computed(() => !!data.value && id.value !== 'new' && !existing.value)
const trail = computed(() => [{ label: t('promotions.navigation.promotions.label'), to: LIST }])

/** A window of the week a promotion runs in: ISO weekdays (1 is Monday) and times as HH:MM. */
interface Window { days: number[], from: string, until: string }
/** A window as the form holds it: the checkbox group's days are strings. */
interface FormWindow { days: string[], from: string, until: string }
const WEEK = ['1', '2', '3', '4', '5', '6', '7'] // not-policy: the days of the week
const EFFECTS: Effect[] = ['percent_off', 'amount_off', 'set_price', 'multi_buy', 'basket_amount_off']
const effectItems = computed(() => EFFECTS.map(value => ({ value, label: t(`promotions.effect.${value}`) })))
const triggerItems = computed(() => (['code', 'automatic', 'staff'] as const).map(value => ({ value, label: t(`promotions.trigger.${value}`) })))
const channelItems = computed(() => (['all', 'online', 'till'] as const).map(value => ({ value, label: t(`promotions.channel.${value}`) })))

interface FormCode { id?: string, code: string, maxUses: number | null }
interface Form {
  name: string
  label: string
  trigger: Trigger
  codes: FormCode[]
  /** A batch of single-use codes to make with a new code promotion; null for none. */
  batch: PromotionBatchForm | null
  effect: Effect
  percent: number | null
  amount: number | null
  multiBuy: 'free' | 'price'
  buyQuantity: number | null
  freeQuantity: number | null
  minSpend: number | null
  targets: PromotionFormTarget[]
  requires: PromotionFormTarget[]
  channel: Channel
  maxUses: number | null
  maxPerSale: number | null
  requirementRefs: string[]
  maxPerPerson: number | null
  countBy: 'item' | 'sale'
  combines: boolean
  notWithRequirements: boolean
  needsReason: boolean
  validFrom: number | null
  validUntil: number | null
  schedule: FormWindow[]
  note: string
}
const firstKind = () => data.value?.kinds[0]?.kind ?? ''
const blank = (): Form => ({
  name: '', label: '', trigger: 'code', codes: [{ code: '', maxUses: null }], batch: null, effect: 'percent_off', percent: 10, amount: null, // not-policy: a new promotion's first guess, ten per cent off
  multiBuy: 'free', buyQuantity: 2, freeQuantity: 1, minSpend: null, targets: [{ kind: firstKind(), scope: {}, quantity: 1 }], requires: [], channel: 'all', // not-policy: a new multi-buy's first guess, two for one
  maxUses: null, maxPerSale: null, requirementRefs: [], maxPerPerson: null, countBy: 'item', combines: false, notWithRequirements: true, needsReason: false, validFrom: null, validUntil: null, schedule: [], note: '',
})
const form = ref<Form>(blank())
const formRefusal = ref<ReturnType<typeof toRefusal> | null>(null)

const targetsOf = (p: Promotion, role: Target['role']) => p.targets.filter(x => x.role === role).map(x => ({ kind: x.kind, scope: { ...x.scope }, quantity: x.quantity }))
const asForm = (p: Promotion): Form => ({
  name: p.name, label: p.label, trigger: p.trigger,
  codes: p.codes.filter(c => c.active).map(c => ({ id: c.id, code: c.code, maxUses: c.maxUses })),
  batch: null,
  effect: p.effect, percent: p.effect === 'percent_off' ? p.value / 100 : null, amount: p.effect === 'percent_off' || (p.effect === 'multi_buy' && p.freeQuantity) ? null : p.value,
  multiBuy: p.freeQuantity ? 'free' : 'price', buyQuantity: p.buyQuantity, freeQuantity: p.freeQuantity, minSpend: p.minSpendMinor,
  targets: targetsOf(p, 'applies'), requires: targetsOf(p, 'requires'), channel: p.channel,
  maxUses: p.maxUses, maxPerSale: p.maxPerSale, requirementRefs: [...p.requirementRefs], maxPerPerson: p.maxPerPerson, countBy: p.countBy, combines: p.combines, notWithRequirements: p.notWithRequirements, needsReason: p.needsReason, validFrom: p.validFrom, validUntil: p.validUntil, schedule: (p.schedule ?? []).map(w => ({ from: w.from, until: w.until, days: w.days.map(String) })), note: p.note ?? '',
})
function valueOf(f: Form) {
  if (f.effect === 'percent_off') return Math.round((f.percent ?? 0) * 100)
  if (f.effect === 'multi_buy' && f.multiBuy === 'free') return 0
  return f.amount ?? 0
}
// The codes typed, and a batch to make with them; none for a promotion that no code starts.
function codesBody(f: Form) {
  if (f.trigger !== 'code') return { codes: [] }
  const codes = f.codes.filter(c => c.code.trim()).map(c => ({ ...(c.id ? { id: c.id } : {}), code: c.code.trim(), maxUses: c.maxUses }))
  return f.batch ? { codes, batch: batchBody(f.batch) } : { codes }
}
const asBody = (f: Form) => ({
  name: f.name.trim(), label: f.label.trim() || f.name.trim(), trigger: f.trigger, effect: f.effect, value: valueOf(f),
  buyQuantity: f.effect === 'multi_buy' ? f.buyQuantity : null,
  freeQuantity: f.effect === 'multi_buy' && f.multiBuy === 'free' ? f.freeQuantity : null,
  minSpendMinor: f.effect === 'basket_amount_off' ? f.minSpend : null,
  ...codesBody(f),
  targets: [
    ...f.targets.map(x => ({ role: 'applies' as const, kind: x.kind, scope: savedScope(x.scope) })),
    ...f.requires.map(x => ({ role: 'requires' as const, kind: x.kind, scope: savedScope(x.scope), quantity: x.quantity })),
  ],
  channel: f.trigger === 'staff' ? 'till' : f.channel, maxUses: f.maxUses, maxPerSale: f.effect === 'basket_amount_off' ? null : f.maxPerSale, countBy: f.countBy,
  // The till does not know who is buying, so a staff promotion is for anyone.
  requirementRefs: f.trigger === 'staff' ? [] : f.requirementRefs, maxPerPerson: f.trigger === 'staff' ? null : f.maxPerPerson,
  combines: f.combines, notWithRequirements: f.notWithRequirements, needsReason: f.trigger === 'staff' && f.needsReason, validFrom: f.validFrom, validUntil: f.validUntil, schedule: f.schedule.length ? f.schedule.map(w => ({ days: w.days.map(Number).sort((a, b) => a - b), from: w.from, until: w.until })) : null, note: f.note.trim() || null,
})
const addCode = () => form.value.codes.push({ code: '', maxUses: null })
// A new window starts as the evenings of the working week, the usual happy hour.
const addWindow = () => form.value.schedule.push({ days: ['1', '2', '3', '4', '5'], from: '17:00', until: '19:00' }) // not-policy: a first guess the form shows
const dayItems = computed(() => WEEK.map(d => ({ value: d, label: t(`promotions.day.${d}`) })))
function timeOf(value: string) {
  try {
    return value ? parseTime(value) : undefined
  }
  catch {
    return undefined
  }
}
const asTime = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:mm

const url = (id: string) => `/api/promotions/${encodeURIComponent(id)}`
const stored = (typed: string) => typed.replace(/\s+/g, '').toUpperCase()
function codeErrors(f: Form) {
  const errors: { name: string, message: string }[] = []
  const typed = f.codes.filter(c => c.code.trim())
  // A batch of codes, made now or already, is enough on its own.
  const batched = !!f.batch || !!existing.value?.batches.some(b => b.left > 0)
  if (!typed.length && !batched) errors.push({ name: 'codes', message: t('promotions.field.codes-needed') })
  if (f.batch && !f.batch.count) errors.push({ name: 'count', message: t('promotions.batch.count-needed') })
  for (const c of typed) {
    if (!/^[A-Za-z0-9 _-]+$/.test(c.code)) errors.push({ name: 'codes', message: t('promotions.field.code-invalid') })
    else if (stored(c.code).length < 3) errors.push({ name: 'codes', message: t('promotions.field.code-short') }) // not-policy: the server's shortest code
  }
  return errors
}
function validate(f: Form) {
  const errors = needs({ name: f.name.trim() })
  if (f.trigger === 'code') errors.push(...codeErrors(f))
  if (f.effect === 'percent_off' && !f.percent) errors.push({ name: 'value', message: t('promotions.field.value-needed') })
  if (['amount_off', 'set_price', 'basket_amount_off'].includes(f.effect) && f.amount === null) errors.push({ name: 'value', message: t('promotions.field.value-needed') })
  if (f.effect === 'multi_buy') {
    if (!f.buyQuantity || f.buyQuantity < 2) errors.push({ name: 'buyQuantity', message: t('promotions.field.buy-needed') })
    if (f.multiBuy === 'free' && (!f.freeQuantity || (f.buyQuantity && f.freeQuantity >= f.buyQuantity))) errors.push({ name: 'freeQuantity', message: t('promotions.field.free-fewer') })
    if (f.multiBuy === 'price' && !f.amount) errors.push({ name: 'value', message: t('promotions.field.value-needed') })
  }
  if (!f.targets.length) errors.push({ name: 'targets', message: t('promotions.field.targets-needed') })
  if (f.validFrom && f.validUntil && f.validUntil <= f.validFrom) errors.push({ name: 'validUntil', message: t('promotions.field.until-after') })
  f.schedule.forEach((w, i) => {
    if (!w.days.length) errors.push({ name: `schedule.${i}.days`, message: t('promotions.field.schedule-days-needed') })
    if (!w.from || !w.until) errors.push({ name: `schedule.${i}.times`, message: t('promotions.field.schedule-times-needed') })
  })
  return errors
}

async function save() {
  const body = asBody(form.value)
  const before = existing.value
  formRefusal.value = null
  try {
    if (before) {
      await $api(url(before.id), { method: 'PUT', body })
      offer(t('promotions.saved', { name: body.name }), async () => {
        await $api(url(before.id), { method: 'PUT', body: asBody(asForm(before)) })
        await refreshNuxtData('promotions:list')
      })
    }
    else {
      const made = await $api<{ id: string }>('/api/promotions', { method: 'POST', body })
      offer(t('promotions.added', { name: body.name }), async () => {
        await $api(`${url(made.id)}/active`, { method: 'POST', body: { active: false } })
        await refreshNuxtData('promotions:list')
      })
    }
    await refresh()
    await navigateTo(LIST)
  }
  catch (e) {
    formRefusal.value = toRefusal(e)
  }
}
const perItem = computed(() => !['basket_amount_off'].includes(form.value.effect))
if (existing.value) form.value = asForm(existing.value)
</script>

<template>
  <PageFrame
    :title="existing ? existing.name : t('promotions.new')"
    :trail="trail"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="missing"
        :title="t('promotions.missing.title')"
        :description="t('promotions.missing.description')"
        icon="i-lucide-percent"
      />
      <div v-else>
        <UForm
          id="promotion-form"
          :state="form"
          :validate="validate"
          class="space-y-8"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="formRefusal" />
          <PageSection :title="t('promotions.section.what')">
            <div class="space-y-4">
              <UFormField
                :label="t('promotions.field.name')"
                :help="t('promotions.field.name-help')"
                name="name"
                required
              >
                <UInput
                  v-model="form.name"
                  maxlength="80"
                  class="w-80"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.label')"
                :help="t('promotions.field.label-help')"
                name="label"
              >
                <UInput
                  v-model="form.label"
                  :placeholder="form.name"
                  maxlength="60"
                  class="w-80"
                />
              </UFormField>

              <UFormField
                :label="t('promotions.field.effect')"
                name="effect"
              >
                <USelect
                  v-model="form.effect"
                  :items="effectItems"
                  class="w-72"
                />
              </UFormField>
              <UFormField
                v-if="form.effect === 'percent_off'"
                :label="t('promotions.field.percent')"
                name="value"
                required
              >
                <FieldNumber
                  v-model="form.percent"
                  :min="1"
                  :max="100"
                  :format-options="{ maximumFractionDigits: 2 }"
                />
              </UFormField>
              <template v-else-if="form.effect === 'multi_buy'">
                <div class="flex flex-wrap gap-4">
                  <UFormField
                    :label="t('promotions.field.buy')"
                    :help="t('promotions.field.buy-help')"
                    name="buyQuantity"
                    required
                  >
                    <FieldNumber
                      :model-value="form.buyQuantity ?? undefined"
                      :min="2"
                      :max="50"
                      @update:model-value="form.buyQuantity = $event ?? null"
                    />
                  </UFormField>
                  <UFormField
                    :label="t('promotions.field.multi-buy')"
                    name="multiBuy"
                  >
                    <USelect
                      v-model="form.multiBuy"
                      :items="[{ value: 'free', label: t('promotions.field.multi-buy-free') }, { value: 'price', label: t('promotions.field.multi-buy-price') }]"
                      class="w-56"
                    />
                  </UFormField>
                </div>
                <UFormField
                  v-if="form.multiBuy === 'free'"
                  :label="t('promotions.field.free')"
                  :help="t('promotions.field.free-help')"
                  name="freeQuantity"
                  required
                >
                  <FieldNumber
                    :model-value="form.freeQuantity ?? undefined"
                    :min="1"
                    :max="49"
                    @update:model-value="form.freeQuantity = $event ?? null"
                  />
                </UFormField>
                <UFormField
                  v-else
                  :label="t('promotions.field.group-price')"
                  name="value"
                  required
                >
                  <FieldMoney
                    v-model="form.amount"
                    :steppers="false"
                    class="w-32"
                  />
                </UFormField>
              </template>
              <template v-else>
                <UFormField
                  :label="t(`promotions.field.amount.${form.effect}`)"
                  name="value"
                  required
                >
                  <FieldMoney
                    v-model="form.amount"
                    :steppers="false"
                    class="w-32"
                  />
                </UFormField>
                <UFormField
                  v-if="form.effect === 'basket_amount_off'"
                  :label="t('promotions.field.min-spend')"
                  :help="t('promotions.field.min-spend-help')"
                  name="minSpendMinor"
                >
                  <FieldMoney
                    v-model="form.minSpend"
                    :steppers="false"
                    class="w-32"
                  />
                </UFormField>
              </template>

              <UFormField
                :label="t(form.effect === 'basket_amount_off' ? 'promotions.field.targets-basket' : 'promotions.field.targets')"
                name="targets"
                required
              >
                <PromotionsTargetList
                  v-model="form.targets"
                  :kinds="data!.kinds"
                  role="applies"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.requires')"
                :help="t('promotions.field.requires-help')"
                name="requires"
              >
                <PromotionsTargetList
                  v-model="form.requires"
                  :kinds="data!.kinds"
                  role="requires"
                />
              </UFormField>

              <UFormField
                v-if="perItem"
                name="notWithRequirements"
              >
                <UCheckbox
                  v-model="form.notWithRequirements"
                  :label="t('promotions.field.not-with-requirements')"
                  :description="t('promotions.field.not-with-requirements-help')"
                />
              </UFormField>
            </div>
          </PageSection>
          <PageSection :title="t('promotions.section.who')">
            <div class="space-y-4">
              <UFormField
                :label="t('promotions.field.trigger')"
                name="trigger"
              >
                <USelect
                  v-model="form.trigger"
                  :items="triggerItems"
                  class="w-64"
                />
              </UFormField>
              <UFormField
                v-if="form.trigger === 'staff'"
                name="needsReason"
              >
                <UCheckbox
                  v-model="form.needsReason"
                  :label="t('promotions.field.needs-reason')"
                  :description="t('promotions.field.needs-reason-help')"
                />
              </UFormField>
              <UFormField
                v-if="form.trigger === 'code'"
                :label="t('promotions.field.codes')"
                :help="t('promotions.field.code-help')"
                name="codes"
                required
              >
                <div class="space-y-2">
                  <div
                    v-for="(c, i) in form.codes"
                    :key="c.id ?? i"
                    class="flex flex-wrap items-center gap-2"
                  >
                    <UInput
                      v-model="c.code"
                      maxlength="32"
                      autocomplete="off"
                      class="w-48 uppercase"
                      :aria-label="t('promotions.field.code')"
                    />
                    <FieldNumber
                      :model-value="c.maxUses ?? undefined"
                      :min="1"
                      :placeholder="t('promotions.field.code-uses')"
                      class="w-36"
                      :aria-label="t('promotions.field.code-uses')"
                      @update:model-value="c.maxUses = $event ?? null"
                    />
                    <IconButton
                      v-if="form.codes.length > 1"
                      icon="i-lucide-x"
                      :label="t('promotions.field.remove-code', { code: c.code || '…' })"
                      @click="form.codes.splice(i, 1)"
                    />
                  </div>
                  <UButton
                    :label="t('promotions.field.add-code')"
                    icon="i-lucide-plus"
                    color="neutral"
                    variant="link"
                    class="px-0"
                    @click="addCode"
                  />
                </div>
              </UFormField>
              <UFormField
                v-if="form.trigger === 'code' && existing"
                :label="t('promotions.batch.title')"
                :help="t('promotions.batch.help')"
              >
                <PromotionsCodeBatches
                  :promotion-id="existing.id"
                  :batches="existing.batches"
                  @changed="refresh()"
                />
              </UFormField>
              <div
                v-else-if="form.trigger === 'code'"
                class="space-y-3"
              >
                <UCheckbox
                  :model-value="!!form.batch"
                  :label="t('promotions.batch.with-new')"
                  :description="t('promotions.batch.help')"
                  @update:model-value="form.batch = $event ? blankBatch() : null"
                />
                <PromotionsBatchFields
                  v-if="form.batch"
                  v-model="form.batch"
                />
              </div>

              <UFormField
                v-if="form.trigger !== 'staff'"
                :label="t('promotions.field.requirements')"
                :help="t('promotions.field.requirements-help')"
                name="requirementRefs"
              >
                <FieldRequirements
                  v-model="form.requirementRefs"
                  :choices="requirementItems(data!.requirementChoices, form.requirementRefs)"
                  :placeholder="t('promotions.field.requirements-anyone')"
                  class="w-80"
                />
              </UFormField>
              <UFormField
                v-if="form.trigger !== 'staff'"
                :label="t('promotions.field.channel')"
                name="channel"
              >
                <USelect
                  v-model="form.channel"
                  :items="channelItems"
                  class="w-56"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.from')"
                name="validFrom"
              >
                <FieldDateTime v-model="form.validFrom" />
              </UFormField>
              <UFormField
                :label="t('promotions.field.until')"
                name="validUntil"
              >
                <FieldDateTime v-model="form.validUntil" />
              </UFormField>
              <UFormField
                :label="t('promotions.field.schedule')"
                :help="t('promotions.field.schedule-help')"
                name="schedule"
              >
                <div class="space-y-3">
                  <div
                    v-for="(w, i) in form.schedule"
                    :key="i"
                    class="space-y-2 rounded-md border border-default p-3"
                  >
                    <UFormField
                      :name="`schedule.${i}.days`"
                      :label="t('promotions.field.schedule-days', { n: i + 1 })"
                    >
                      <UCheckboxGroup
                        v-model="w.days"
                        :items="dayItems"
                        orientation="horizontal"
                      />
                    </UFormField>
                    <div class="flex flex-wrap items-end gap-3">
                      <UFormField
                        :name="`schedule.${i}.times`"
                        :label="t('promotions.field.schedule-from')"
                      >
                        <UInputTime
                          :model-value="timeOf(w.from)"
                          :hour-cycle="24"
                          class="w-24"
                          @update:model-value="w.from = asTime($event)"
                        />
                      </UFormField>
                      <UFormField :label="t('promotions.field.schedule-until')">
                        <UInputTime
                          :model-value="timeOf(w.until)"
                          :hour-cycle="24"
                          class="w-24"
                          @update:model-value="w.until = asTime($event)"
                        />
                      </UFormField>
                      <IconButton
                        icon="i-lucide-x"
                        :label="t('promotions.field.schedule-remove', { n: i + 1 })"
                        @click="form.schedule.splice(i, 1)"
                      />
                    </div>
                  </div>
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-clock"
                    :label="t('promotions.field.schedule-add')"
                    @click="addWindow()"
                  />
                </div>
              </UFormField>
            </div>
          </PageSection>
          <PageSection :title="t('promotions.section.limits')">
            <div class="space-y-4">
              <div class="flex flex-wrap gap-4">
                <UFormField
                  :label="t('promotions.field.max-uses')"
                  :help="t(`promotions.field.max-uses-help.${form.countBy}`)"
                  name="maxUses"
                >
                  <FieldNumber
                    :model-value="form.maxUses ?? undefined"
                    :min="1"
                    @update:model-value="form.maxUses = $event ?? null"
                  />
                </UFormField>
                <UFormField
                  v-if="perItem"
                  :label="t('promotions.field.per-sale')"
                  :help="t('promotions.field.per-sale-help')"
                  name="maxPerSale"
                >
                  <FieldNumber
                    :model-value="form.maxPerSale ?? undefined"
                    :min="1"
                    @update:model-value="form.maxPerSale = $event ?? null"
                  />
                </UFormField>
                <UFormField
                  v-if="form.trigger !== 'staff'"
                  :label="t('promotions.field.per-person')"
                  :help="t('promotions.field.per-person-help')"
                  name="maxPerPerson"
                >
                  <FieldNumber
                    :model-value="form.maxPerPerson ?? undefined"
                    :min="1"
                    :max="1000"
                    @update:model-value="form.maxPerPerson = $event ?? null"
                  />
                </UFormField>
              </div>
              <UFormField
                v-if="perItem"
                :label="t('promotions.field.count-by')"
                name="countBy"
              >
                <USelect
                  v-model="form.countBy"
                  :items="[{ value: 'item', label: t('promotions.count-by.item') }, { value: 'sale', label: t('promotions.count-by.sale') }]"
                  class="w-56"
                />
              </UFormField>
              <UFormField
                v-if="perItem"
                name="combines"
              >
                <UCheckbox
                  v-model="form.combines"
                  :label="t('promotions.field.combines')"
                  :description="t('promotions.field.combines-help')"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.note')"
                :help="t('promotions.field.note-help')"
                name="note"
              >
                <UInput
                  v-model="form.note"
                  maxlength="200"
                  class="w-80"
                />
              </UFormField>
            </div>
          </PageSection>
        </UForm>
      </div>
    </DataBoundary>
    <template
      v-if="!missing"
      #footer
    >
      <UButton
        type="submit"
        form="promotion-form"
        :label="t('promotions.save')"
      />
      <UButton
        :label="t('promotions.cancel')"
        :to="LIST"
        color="neutral"
        variant="outline"
      />
    </template>
  </PageFrame>
</template>
