<!-- A purpose's fields (SP-07), on its own page: its name and tier, who may book for it and how it is
     decided, then its limits, each taking the theatre's default until given its own. -->
<script setup lang="ts">
export interface Purpose {
  id: string
  slug: string
  name: string
  description: string | null
  tier: number
  openTo: 'bookers' | 'production-team' | 'staff'
  needsProduction: boolean
  approval: 'automatic' | 'approval'
  maxLengthMinutes: number | null
  maxAheadDays: number | null
  minNoticeMinutes: number | null
  mayRepeat: boolean
  canBeBumped: boolean
  requirements: string[]
  state: 'active' | 'retired'
}
export type PurposeFields = Omit<Purpose, 'id' | 'slug' | 'state' | 'description'> & { description: string }

const props = defineProps<{ savedTier: number | null, fallbacks: { maxLengthMinutes: number, maxAheadDays: number, minNoticeMinutes: number }, requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }>()
const form = defineModel<PurposeFields>({ required: true })
const { t } = useT()
const { requirementItems } = useRequirementChoices()
const tierItems = computed(() => Array.from({ length: 9 }, (_, i) => ({ value: i + 1, label: i === 0 ? t('spaces.purposes.tier-highest', { tier: 1 }) : i === 8 ? t('spaces.purposes.tier-lowest', { tier: 9 }) : String(i + 1) })))
const openToItems = computed(() => (['bookers', 'production-team', 'staff'] as const).map(v => ({ value: v, label: t(`spaces.purposes.open-to.${v}`) })))
const approvalItems = computed(() => (['automatic', 'approval'] as const).map(v => ({ value: v, label: t(`spaces.purposes.approval.${v}`) })))
watch(() => form.value.openTo, (to) => { if (to === 'production-team') form.value.needsProduction = true })
</script>

<template>
  <FieldGroup
    :title="t('spaces.purposes.group.about')"
    first
  >
    <UFormField
      name="name"
      :label="t('spaces.purposes.name')"
      required
    >
      <UInput
        v-model="form.name"
        maxlength="60"
      />
    </UFormField>
    <UFormField :label="t('spaces.purposes.about')">
      <UTextarea
        v-model="form.description"
        maxlength="300"
        :rows="2"
      />
    </UFormField>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :label="t('spaces.purposes.tier-label')"
        :help="props.savedTier !== null && props.savedTier !== form.tier ? t('spaces.purposes.tier-changed') : t('spaces.purposes.tier-help')"
      >
        <USelect
          v-model="form.tier"
          :items="tierItems"
        />
      </UFormField>
      <UFormField :label="t('spaces.purposes.open-to.label')">
        <USelect
          v-model="form.openTo"
          :items="openToItems"
        />
      </UFormField>
      <UFormField
        :label="t('spaces.purposes.approval.label')"
        :help="t('spaces.purposes.approval.help')"
      >
        <USelect
          v-model="form.approval"
          :items="approvalItems"
        />
      </UFormField>
    </div>
    <UCheckbox
      v-model="form.needsProduction"
      :disabled="form.openTo === 'production-team'"
      :label="t('spaces.purposes.needs-production')"
      :description="t('spaces.purposes.needs-production-help')"
    />
  </FieldGroup>
  <FieldGroup :title="t('spaces.purposes.group.limits')">
    <div class="grid gap-4 sm:grid-cols-3">
      <UFormField :label="t('spaces.purposes.max-length')">
        <DefaultedMinutes
          v-model="form.maxLengthMinutes"
          :fallback="fallbacks.maxLengthMinutes"
          :min="15"
          :max="1440"
          :label="t('spaces.purposes.max-length')"
        />
      </UFormField>
      <UFormField :label="t('spaces.purposes.max-ahead')">
        <DefaultedNumber
          v-model="form.maxAheadDays"
          :fallback="fallbacks.maxAheadDays"
          :min="1"
          :max="730"
          :label="t('spaces.purposes.max-ahead')"
        />
      </UFormField>
      <UFormField :label="t('spaces.purposes.min-notice')">
        <DefaultedMinutes
          v-model="form.minNoticeMinutes"
          :fallback="fallbacks.minNoticeMinutes"
          :min="0"
          :max="20160"
          :label="t('spaces.purposes.min-notice')"
        />
      </UFormField>
    </div>
    <UCheckbox
      v-model="form.mayRepeat"
      :label="t('spaces.purposes.may-repeat')"
    />
    <UCheckbox
      v-model="form.canBeBumped"
      :label="t('spaces.purposes.can-be-bumped')"
      :description="t('spaces.purposes.can-be-bumped-help')"
    />
    <UFormField
      v-if="requirementChoices.options.length || form.requirements.length"
      name="requirements"
      :label="t('spaces.requirements.label')"
      :help="t('spaces.requirements.purpose-help')"
    >
      <FieldRequirements
        v-model="form.requirements"
        :choices="requirementItems(requirementChoices, form.requirements)"
      />
    </UFormField>
  </FieldGroup>
</template>
