<!-- A production's Details tab (C-02, C-23): its words, where it sits in the programme, the night's
     timings and its public page, checked with the route's own schema. Leaving with changes asks first. -->
<script setup lang="ts">
import { z } from 'zod'
import { productionPatch } from '../../server/programme/input'
import { blankAsNull } from '../../shared/validation'
import { LATECOMER_RULES } from '../../shared/latecomers'

interface Details {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  description: string | null
  kind: 'own' | 'visiting' | 'hire' | 'event'
  categoryTermId: string | null
  seasonId: string | null
  usualSpaceId: string | null
  companyName: string | null
  contentNote: string | null
  runningMinutes: number | null
  intervalCount: number
  intervalMinutes: number | null
  doorsBeforeMinutes: number | null
  capacity: number | null
  externalBookingUrl: string | null
  freeTurnUp: boolean
  latecomers: string | null
  creditsPublic: boolean
  listed: boolean
  state: string
}
interface Option { id: string, label: string, retired: boolean }
const props = defineProps<{
  production: Details
  theatre: { runningMinutes: number, doorsBeforeMinutes: number, intervalMinutes: number, latecomers: string }
  sellsHere: boolean
  fieldNotes?: Record<string, { key: string, params?: Record<string, string> }[]>
  options: { categories: Option[], seasons: { id: string, name: string }[], spaces: { id: string, label: string }[] }
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const say = useRecordToast(`core.production:${props.production.id}`)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const KINDS = computed(() => (['own', 'visiting', 'hire', 'event'] as const).map(value => ({ value, label: t(`core.productions.kinds.${value}`) })))
const NONE = '__none'
const categories = computed(() => props.options.categories.filter(c => !c.retired || c.id === props.production.categoryTermId).map(c => ({ value: c.id, label: c.label })))
const seasons = computed(() => [{ value: NONE, label: t('core.productions.new.no-season') }, ...props.options.seasons.map(s => ({ value: s.id, label: s.name }))])
const spaces = computed(() => [{ value: NONE, label: t('core.productions.new.space-none') }, ...props.options.spaces.map(s => ({ value: s.id, label: s.label }))])

const details = reactive({
  title: '', slug: '', subtitle: '', summary: '', description: '', kind: 'own' as Details['kind'], categoryTermId: '', seasonId: NONE, usualSpaceId: NONE, companyName: '',
  contentNote: '', runningMinutes: null as number | null, intervalCount: 0, intervalMinutes: null as number | null, doorsBeforeMinutes: null as number | null,
  capacity: null as number | null, bookedElsewhere: false, externalBookingUrl: '', freeTurnUp: false, latecomers: NONE as string, creditsPublic: true, listed: true,
})
// When latecomers are let in: the theatre's usual practice unless the show says otherwise. Each date may differ too.
const latecomerItems = computed(() => [
  { value: NONE, label: t('core.production.latecomers.usual', { rule: t(`core.latecomers.short.${props.theatre.latecomers ?? 'suitable-point'}`).toLowerCase() }) },
  ...LATECOMER_RULES.map(value => ({ value, label: t(`core.latecomers.short.${value}`) })),
])
const withLatecomers = (schema: z.ZodType) => z.preprocess(v => ({ ...(v as object), latecomers: (v as { latecomers?: string }).latecomers === NONE ? null : (v as { latecomers?: string }).latecomers }), schema)
// Other modules' notes on a field, such as Companies keeping the company name in step.
const noteOn = (field: string) => (props.fieldNotes?.[field] ?? []).map(n => t(n.key, n.params)).join(' ') || undefined
// With nothing here selling tickets, every production is booked elsewhere (Matt, 2026-11-17).
const elsewhere = computed(() => !props.sellsHere || details.bookedElsewhere)
// Checked as it will be sent, with the schema the route uses. A production ticked as booked elsewhere
// needs its link; with nothing here selling tickets a details saves without one, and only publishing
// (and a published production) needs it, unless it is free with nothing to book.
// Bound from here: a literal `//` in this template's attribute trips the template type check.
const linkPlaceholder = 'https://'
const linkNeeded = computed(() => elsewhere.value && !details.freeTurnUp && (props.sellsHere || props.production.state === 'published'))
const detailsForm = useFormRef('detailsForm')
const detailsSchema = computed(() => withLatecomers(linkNeeded.value
  ? blankAsNull(productionPatch.extend({ externalBookingUrl: productionPatch.shape.externalBookingUrl.unwrap().unwrap() }))
  : elsewhere.value
    ? blankAsNull(productionPatch)
    : z.preprocess(v => ({ ...(v as object), externalBookingUrl: null }), blankAsNull(productionPatch))))
const detailsFrom = (p: Details) => ({
  title: p.title, slug: p.slug, subtitle: p.subtitle ?? '', summary: p.summary ?? '', description: p.description ?? '', kind: p.kind, categoryTermId: p.categoryTermId ?? '',
  seasonId: p.seasonId ?? NONE, usualSpaceId: p.usualSpaceId ?? NONE, companyName: p.companyName ?? '', contentNote: p.contentNote ?? '', runningMinutes: p.runningMinutes,
  intervalCount: p.intervalCount, intervalMinutes: p.intervalMinutes, doorsBeforeMinutes: p.doorsBeforeMinutes, capacity: p.capacity,
  bookedElsewhere: !!p.externalBookingUrl, externalBookingUrl: p.externalBookingUrl ?? '', freeTurnUp: p.freeTurnUp, latecomers: p.latecomers ?? NONE, creditsPublic: p.creditsPublic, listed: p.listed,
})
const resetDetails = () => Object.assign(details, detailsFrom(props.production))
watch(() => props.production, resetDetails, { immediate: true })
// Leaving the Details tab, or the page, with changes asks first; leaving drops them.
const detailsDirty = computed(() => JSON.stringify({ ...details }) !== JSON.stringify(detailsFrom(props.production)))
useLeaveGuard(detailsDirty, { query: ['tab'], thing: t('core.production.this-tab'), discard: resetDetails })

async function saveDetails() {
  refusal.value = null
  try {
    await $api<unknown>(`/api/core/productions/${props.production.id}` as string, { method: 'PATCH', body: {
      ...(({ bookedElsewhere: _, ...rest }) => rest)(details),
      categoryTermId: details.categoryTermId || null,
      seasonId: details.seasonId === NONE ? null : details.seasonId,
      usualSpaceId: details.usualSpaceId === NONE ? null : details.usualSpaceId,
      latecomers: details.latecomers === NONE ? null : details.latecomers,
      externalBookingUrl: elsewhere.value && !details.freeTurnUp ? details.externalBookingUrl.trim() || null : null,
      runningMinutes: details.runningMinutes || null,
    } })
    emit('changed')
    say({ title: t('core.production.saved') })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    detailsForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <PageSection :title="t('core.production.tabs.details')">
    <RefusalNotice :refusal="refusal" />
    <UForm
      id="production-details"
      ref="detailsForm"
      :schema="detailsSchema"
      :state="details"
      class="space-y-4"
      novalidate
      @submit="saveDetails"
    >
      <UFormField
        name="title"
        :label="t('core.productions.new.title-label')"
        required
      >
        <UInput
          v-model="details.title"
          maxlength="200"
        />
      </UFormField>
      <UFormField
        name="subtitle"
        :label="t('core.production.fields.subtitle')"
      >
        <UInput
          v-model="details.subtitle"
          maxlength="200"
        />
      </UFormField>
      <UFormField
        name="summary"
        :label="t('core.production.fields.summary')"
        :help="t('core.production.fields.summary-help')"
      >
        <UTextarea
          v-model="details.summary"
          :rows="2"
          maxlength="300"
        />
      </UFormField>
      <UFormField
        name="description"
        :label="t('core.production.fields.description')"
      >
        <template #help>
          <MarkdownText
            :text="t('core.production.fields.description-help')"
            inline
          />
        </template>
        <UTextarea
          v-model="details.description"
          :rows="6"
          maxlength="20000"
        />
      </UFormField>
      <FieldGroup :title="t('core.production.groups.programme')">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="kind"
            :label="t('core.productions.new.kind')"
          >
            <USelect
              v-model="details.kind"
              :items="KINDS"
            />
          </UFormField>
          <UFormField
            name="categoryTermId"
            :label="t('core.production.fields.category')"
            :help="t('core.production.fields.category-help')"
          >
            <USelectMenu
              v-model="details.categoryTermId"
              value-key="value"
              :items="categories"
              :placeholder="t('core.production.fields.category-choose')"
            />
          </UFormField>
          <UFormField
            name="seasonId"
            :label="t('core.productions.season')"
            :help="t('core.production.fields.season-help')"
          >
            <USelectMenu
              v-model="details.seasonId"
              value-key="value"
              :items="seasons"
            />
          </UFormField>
          <UFormField
            name="usualSpaceId"
            :label="t('core.productions.new.space')"
            :help="t('core.productions.new.space-help')"
          >
            <USelectMenu
              v-model="details.usualSpaceId"
              value-key="value"
              :items="spaces"
            />
          </UFormField>
          <UFormField
            v-if="details.kind !== 'own'"
            name="companyName"
            :label="t('core.production.fields.company')"
            :help="noteOn('companyName')"
          >
            <UInput
              v-model="details.companyName"
              maxlength="200"
            />
          </UFormField>
        </div>
      </FieldGroup>
      <ProductionNightFields
        v-model:running-minutes="details.runningMinutes"
        v-model:doors-before-minutes="details.doorsBeforeMinutes"
        v-model:interval-count="details.intervalCount"
        v-model:interval-minutes="details.intervalMinutes"
        v-model:capacity="details.capacity"
        v-model:latecomers="details.latecomers"
        :theatre="theatre"
        :latecomer-items="latecomerItems"
      />
      <FieldGroup :title="t('core.production.groups.public')">
        <UFormField
          name="slug"
          :label="t('core.production.fields.slug')"
          :help="t('core.production.fields.slug-help')"
        >
          <UInput
            v-model="details.slug"
            maxlength="60"
          />
        </UFormField>
        <UCheckbox
          :model-value="elsewhere"
          :disabled="!sellsHere"
          :label="t('core.production.fields.elsewhere')"
          :description="sellsHere ? t('core.production.fields.elsewhere-help') : t('core.production.fields.elsewhere-always')"
          @update:model-value="details.bookedElsewhere = !!$event"
        />
        <UCheckbox
          v-model="details.freeTurnUp"
          :label="t('core.production.fields.free-turn-up')"
          :description="t('core.production.fields.free-turn-up-help')"
        />
        <UFormField
          v-if="elsewhere && !details.freeTurnUp"
          :label="t('core.production.fields.link')"
          name="externalBookingUrl"
          :required="linkNeeded"
          :help="linkNeeded ? undefined : t('core.production.fields.link-help')"
        >
          <UInput
            v-model="details.externalBookingUrl"
            type="url"
            :placeholder="linkPlaceholder"
          />
        </UFormField>
        <UCheckbox
          v-model="details.creditsPublic"
          :label="t('core.production.fields.credits-public')"
        />
        <UCheckbox
          v-model="details.listed"
          :label="t('core.production.fields.listed')"
          :description="t('core.production.fields.listed-help')"
        />
      </FieldGroup>
    </UForm>
    <template #footer>
      <UButton
        type="submit"
        form="production-details"
        :loading="detailsForm?.loading"
        :label="t('core.production.save')"
      />
    </template>
  </PageSection>
</template>
