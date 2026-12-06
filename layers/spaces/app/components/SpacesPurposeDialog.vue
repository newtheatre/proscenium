<!-- Adding or changing a purpose (SP-07): its name and tier, who may book for it and how it is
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

const props = defineProps<{ purpose: Purpose | null, fallbacks: { maxLengthMinutes: number, maxAheadDays: number, minNoticeMinutes: number }, requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const blank = () => ({ name: '', description: '', tier: 5, openTo: 'bookers' as Purpose['openTo'], needsProduction: false, approval: 'automatic' as Purpose['approval'], maxLengthMinutes: null as number | null, maxAheadDays: null as number | null, minNoticeMinutes: null as number | null, mayRepeat: true, canBeBumped: true, requirements: [] as string[] }) // not-policy: a new purpose's starting values
const form = ref(blank())
const purposeForm = useFormRef('purposeForm')
const { requirementItems } = useRequirementChoices()
const tierItems = computed(() => Array.from({ length: 9 }, (_, i) => ({ value: i + 1, label: i === 0 ? t('spaces.purposes.tier-highest', { tier: 1 }) : i === 8 ? t('spaces.purposes.tier-lowest', { tier: 9 }) : String(i + 1) })))
const openToItems = computed(() => (['bookers', 'production-team', 'staff'] as const).map(v => ({ value: v, label: t(`spaces.purposes.open-to.${v}`) })))
const approvalItems = computed(() => (['automatic', 'approval'] as const).map(v => ({ value: v, label: t(`spaces.purposes.approval.${v}`) })))
watch(() => form.value.openTo, (to) => { if (to === 'production-team') form.value.needsProduction = true })

watch(open, (now) => {
  if (!now) return
  const p = props.purpose
  form.value = p ? { name: p.name, description: p.description ?? '', tier: p.tier, openTo: p.openTo, needsProduction: p.needsProduction, approval: p.approval, maxLengthMinutes: p.maxLengthMinutes, maxAheadDays: p.maxAheadDays, minNoticeMinutes: p.minNoticeMinutes, mayRepeat: p.mayRepeat, canBeBumped: p.canBeBumped, requirements: [...p.requirements] } : blank()
  refusal.value = null
}, { immediate: true })

async function save() {
  refusal.value = null
  const body = { ...form.value, name: form.value.name.trim(), description: form.value.description.trim() || null }
  try {
    if (props.purpose) await $api(`/api/spaces/purposes/${props.purpose.id}`, { method: 'PUT', body })
    else await $api('/api/spaces/purposes', { method: 'POST', body })
    toast.add({ title: t(props.purpose ? 'spaces.purposes.saved' : 'spaces.purposes.added', { name: body.name }), color: 'success' })
    open.value = false
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="purpose ? t('spaces.purposes.edit-title', { name: purpose.name }) : t('spaces.purposes.add')"
  >
    <template #body>
      <UForm
        id="spaces-purpose"
        ref="purposeForm"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ name: form.name })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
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
            :help="purpose && purpose.tier !== form.tier ? t('spaces.purposes.tier-changed') : t('spaces.purposes.tier-help')"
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
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-purpose"
        :loading="purposeForm?.loading"
        :label="purpose ? t('spaces.save') : t('spaces.purposes.add')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('spaces.book.cancel')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
