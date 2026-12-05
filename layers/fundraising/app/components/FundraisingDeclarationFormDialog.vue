<!-- Staff entering a declaration (FR-24, G7): a signed paper form for a person or an email address,
     with its scan if there is one, or a new name or address replacing one in force. Either way the
     declaration is enduring. -->
<script setup lang="ts">
const props = defineProps<{ offer: GiftAidOffer, supersedes?: string, canSearch?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [declarationId: string] }>()
const { t } = useT()
const { toLocal } = useDates()
const formEl = useFormRef('formEl')
const { refusal, fresh, post } = useDeclarationPost(formEl)
const { declaration, validate: validateDeclarant, body } = useGiftAidDeclaration(true)
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const donor = reactive({ by: 'typed' as 'account' | 'typed', accountId: undefined as string | undefined, email: '', madeOn: today(), scan: null as File | null })
const { scanOf, forget } = useDeclarationScan()
const scanProblem = ref('')
const byItems = computed(() => (['account', 'typed'] as const).map(value => ({ value, label: t(`fundraising.declaration.by.${value}`) })))
watch(open, (now) => {
  if (!now) return
  Object.assign(declaration, { title: '', firstName: '', lastName: '', house: '', postcode: '', overseas: false })
  Object.assign(donor, { by: props.canSearch ? 'account' : 'typed', accountId: undefined, email: '', madeOn: today(), scan: null })
  scanProblem.value = ''
  forget()
  fresh()
})

function validate() {
  const errors = validateDeclarant()
  if (!props.supersedes && donor.by === 'account' && !donor.accountId) errors.push({ name: 'accountId', message: t('fundraising.declaration.person-needed') })
  if (!props.supersedes && donor.by === 'typed' && !donor.email.trim()) errors.push({ name: 'email', message: t('fundraising.declaration.no-donor') })
  return errors
}

async function save() {
  const { scope: _scope, ...fields } = body(props.offer)!
  const path = props.supersedes ? `/api/fundraising/declarations/${props.supersedes}/supersede` : '/api/fundraising/declarations'
  const who = donor.by === 'account' ? { accountId: donor.accountId } : { email: donor.email.trim() || undefined }
  scanProblem.value = ''
  let scan
  try {
    scan = donor.scan && !props.supersedes ? await scanOf(donor.scan) : undefined
  }
  catch (e) {
    scanProblem.value = e instanceof Error ? e.message : t('fundraising.declaration.scan-refused')
    return
  }
  const made = await post<{ declarationId: string }>(path, props.supersedes ? fields : { ...fields, ...who, madeOn: donor.madeOn, scan }, t('fundraising.declaration.saved'))
  if (!made) return
  open.value = false
  emit('saved', made.declarationId)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(supersedes ? 'fundraising.declaration.supersede' : 'fundraising.declaration.paper')"
    :description="t(supersedes ? 'fundraising.declaration.supersede-help' : 'fundraising.declaration.paper-help')"
  >
    <template #body>
      <UForm
        id="fundraising-declaration-form"
        ref="formEl"
        :state="declaration"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <template v-if="!supersedes">
          <UFormField
            v-if="canSearch"
            name="by"
          >
            <URadioGroup
              v-model="donor.by"
              :items="byItems"
              orientation="horizontal"
            />
          </UFormField>
          <UFormField
            v-if="canSearch && donor.by === 'account'"
            name="accountId"
            :label="t('fundraising.record.person')"
            required
          >
            <PersonPicker v-model="donor.accountId" />
          </UFormField>
          <UFormField
            v-else
            name="email"
            :label="t('fundraising.record.email')"
            :help="t('fundraising.declaration.email-help')"
            required
          >
            <UInput
              v-model="donor.email"
              type="email"
              maxlength="254"
            />
          </UFormField>
          <UFormField
            name="madeOn"
            :label="t('fundraising.declaration.signed-on')"
            required
          >
            <FieldDate
              v-model="donor.madeOn"
              :max="today()"
            />
          </UFormField>
          <UFormField
            name="scan"
            :label="t('fundraising.declaration.scan')"
            :help="t('fundraising.declaration.scan-help')"
            :error="scanProblem || undefined"
          >
            <UFileUpload
              v-model="donor.scan"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              :label="t('fundraising.declaration.scan-drop')"
              class="w-full"
            />
          </UFormField>
        </template>
        <FundraisingDeclarantFields v-model:declaration="declaration" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-declaration-form"
        :loading="formEl?.loading"
        :label="t('fundraising.declaration.save')"
      />
    </template>
  </UModal>
</template>
