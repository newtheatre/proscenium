<!-- Adding a person to a shift on a performance's rota (Front of house specification, part 5,
     "Performance rota"). Eligibility is checked by the server; once it says no, the button becomes
     "Add anyway" and the override is recorded. The page opens it by setting `shift`. -->
<script setup lang="ts">
import { rotaShiftName, rotaShiftPath, type RotaShift } from '../utils/rota'

const shift = defineModel<RotaShift | null>('shift', { required: true })
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()

const form = ref({ accountId: undefined as string | undefined })
const needsOverride = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(shift, () => {
  form.value = { accountId: undefined }
  needsOverride.value = false
  refusal.value = null
})

async function add() {
  refusal.value = null
  try {
    const done = await write<{ crewQuestions: { name: string } | null }>(rotaShiftPath(shift.value!, '/assign'), { method: 'POST', body: { accountId: form.value.accountId, ...(needsOverride.value ? { override: true } : {}) } })
    toast.add({ title: t('front-of-house.rota.added'), color: 'success' })
    // A crew call's questions come first for volunteers; a manager is only told (CC1).
    if (done.crewQuestions) toast.add({ title: t('front-of-house.crew-calls.assigned-unanswered', { call: done.crewQuestions.name }), color: 'warning', icon: 'i-lucide-clipboard-list' })
    shift.value = null
    emit('added')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    needsOverride.value = refusal.value?.code === 'front-of-house.not-eligible'
  }
}
const addForm = useFormRef('addForm')
</script>

<template>
  <UModal
    :open="shift !== null"
    :title="shift ? t('front-of-house.rota.add-to', { duty: rotaShiftName(shift) }) : ''"
    @update:open="v => { if (!v) shift = null }"
  >
    <template #body>
      <UForm
        id="fh-rota-add-person"
        ref="addForm"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ accountId: form.accountId })"
        novalidate
        @submit="add"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="accountId"
          :label="t('front-of-house.rota.person')"
          required
        >
          <PersonPicker
            v-model="form.accountId"
            :endpoint="shift ? rotaShiftPath(shift, '/people') : undefined"
            :exclude="shift?.people.map(p => p.accountId)"
            @update:model-value="needsOverride = false"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fh-rota-add-person"
        :loading="addForm?.loading"
        :label="needsOverride ? t('front-of-house.rota.add-anyway') : t('front-of-house.rota.add-person')"
        :color="needsOverride ? 'warning' : 'primary'"
      />
    </template>
  </UModal>
</template>
