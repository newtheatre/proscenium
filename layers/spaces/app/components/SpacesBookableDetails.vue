<!-- A bookable's details (SP-06, SP-11, SP-12): for a resource its name, home and who runs it; for any
     bookable how requests are decided, what bookers are told, its colour and its longest booking. -->
<script setup lang="ts">
import { COLOURS } from '../../shared/setup'

export interface Bookable {
  id: string
  kind: 'space' | 'resource'
  name: string
  venueId: string | null
  control: 'own' | 'external'
  approval: 'by-purpose' | 'always'
  approvalNote: string | null
  externalContact: string | null
  alwaysOpen: boolean
  maxLengthMinutes: number | null
  guidance: string | null
  colour: typeof COLOURS[number] | null
  requirements: string[]
  state: 'active' | 'paused' | 'archived'
  capacity: number | null
}

const props = defineProps<{ bookable: Bookable, venues: { id: string, name: string }[], fallbackMinutes: number, requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const details = ref({ name: '', homeVenueId: null as string | null, control: 'own' as 'own' | 'external', approval: 'by-purpose' as 'by-purpose' | 'always', approvalNote: '', externalContact: '', guidance: '', colour: null as Bookable['colour'], maxLengthMinutes: null as number | null, requirements: [] as string[] })
watch(() => props.bookable, (b) => {
  details.value = { name: b.name, homeVenueId: b.venueId, control: b.control, approval: b.approval, approvalNote: b.approvalNote ?? '', externalContact: b.externalContact ?? '', guidance: b.guidance ?? '', colour: b.colour, maxLengthMinutes: b.maxLengthMinutes, requirements: [...b.requirements] }
}, { immediate: true })
const external = computed(() => details.value.control === 'external')
const controlItems = computed(() => [{ value: 'own', label: t('spaces.bookables.control.own') }, { value: 'external', label: t('spaces.bookables.control.external') }])
const approvalItems = computed(() => [{ value: 'by-purpose', label: t('spaces.bookable.approval.by-purpose') }, { value: 'always', label: t('spaces.bookable.approval.always') }])
// A select cannot hold null, so having none is an item of its own.
const NONE = 'none'
const colourItems = computed(() => [{ value: NONE, label: t('spaces.bookable.colour-none') }, ...COLOURS.map(c => ({ value: c, label: t(`spaces.colours.${c}`) }))])
const venueItems = computed(() => [{ value: NONE, label: t('spaces.bookables.no-home-venue') }, ...props.venues.map(v => ({ value: v.id, label: v.name }))])
const detailsForm = useFormRef('detailsForm')
const { requirementItems } = useRequirementChoices()

async function saveDetails() {
  refusal.value = null
  const b = props.bookable
  const v = details.value
  try {
    await $api(`/api/spaces/bookables/${b.id}`, {
      method: 'PUT',
      body: {
        ...(b.kind === 'resource' ? { name: v.name.trim(), homeVenueId: v.homeVenueId, control: v.control } : {}),
        approval: v.approval,
        approvalNote: v.approvalNote.trim() || null,
        externalContact: external.value ? v.externalContact.trim() || null : null,
        guidance: v.guidance.trim() || null,
        colour: v.colour,
        maxLengthMinutes: v.maxLengthMinutes,
        requirements: v.requirements,
      },
    })
    toast.add({ title: t('spaces.bookable.saved', { name: b.kind === 'resource' ? v.name.trim() : b.name }), color: 'success' })
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UForm
    id="spaces-bookable-details"
    ref="detailsForm"
    class="max-w-2xl space-y-4"
    :state="details"
    :validate="() => bookable.kind === 'resource' ? needs({ name: details.name }) : []"
    novalidate
    @submit="saveDetails"
  >
    <RefusalNotice :refusal="refusal" />
    <template v-if="bookable.kind === 'resource'">
      <UFormField
        name="name"
        :label="t('spaces.bookables.name')"
        required
      >
        <UInput
          v-model="details.name"
          maxlength="80"
        />
      </UFormField>
      <UFormField
        :label="t('spaces.bookables.home-venue')"
        :help="t('spaces.bookables.home-venue-help')"
      >
        <USelect
          :model-value="details.homeVenueId ?? NONE"
          :items="venueItems"
          @update:model-value="details.homeVenueId = $event === NONE ? null : $event as string"
        />
      </UFormField>
      <UFormField :label="t('spaces.bookables.control.label')">
        <USelect
          v-model="details.control"
          :items="controlItems"
        />
      </UFormField>
    </template>
    <UAlert
      v-else-if="external"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      :description="t('spaces.bookable.external-space')"
    />
    <UFormField
      v-if="external"
      :label="t('spaces.bookables.contact')"
      :help="t('spaces.bookables.contact-help')"
    >
      <UInput
        v-model="details.externalContact"
        maxlength="200"
      />
    </UFormField>
    <UFormField
      :label="t('spaces.bookable.approval.label')"
      :help="external ? t('spaces.bookable.approval.external-help') : t('spaces.bookable.approval.help')"
    >
      <USelect
        v-model="details.approval"
        :items="approvalItems"
      />
    </UFormField>
    <UFormField
      :label="t('spaces.bookables.approval-note')"
      :help="t('spaces.bookables.approval-note-help')"
    >
      <UTextarea
        v-model="details.approvalNote"
        maxlength="500"
        :rows="2"
      />
    </UFormField>
    <UFormField
      :label="t('spaces.bookable.guidance')"
      :help="t('spaces.bookable.guidance-help')"
    >
      <UTextarea
        v-model="details.guidance"
        maxlength="1000"
        :rows="3"
      />
    </UFormField>
    <UFormField
      v-if="requirementChoices.options.length || details.requirements.length"
      name="requirements"
      :label="t('spaces.requirements.label')"
      :help="t('spaces.requirements.bookable-help')"
    >
      <FieldRequirements
        v-model="details.requirements"
        :choices="requirementItems(requirementChoices, details.requirements)"
      />
    </UFormField>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField :label="t('spaces.bookable.colour')">
        <USelect
          :model-value="details.colour ?? NONE"
          :items="colourItems"
          @update:model-value="details.colour = $event === NONE ? null : $event as Bookable['colour']"
        >
          <template #item-leading="{ item }">
            <span
              :class="['size-3 rounded-sm border', (item as { value: string }).value]"
              style="background: var(--cal-fill); border-color: var(--cal-edge)"
            />
          </template>
        </USelect>
      </UFormField>
      <UFormField
        :label="t('spaces.bookable.max-length')"
        :help="t('spaces.bookable.max-length-help')"
      >
        <DefaultedMinutes
          v-model="details.maxLengthMinutes"
          :fallback="fallbackMinutes"
          :min="15"
          :max="1440"
          :label="t('spaces.bookable.max-length')"
        />
      </UFormField>
    </div>
    <UButton
      type="submit"
      :loading="detailsForm?.loading"
      :disabled="bookable.state === 'archived'"
      :label="t('spaces.save')"
    />
  </UForm>
</template>
