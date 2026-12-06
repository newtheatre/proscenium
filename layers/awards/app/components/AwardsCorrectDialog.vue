<!-- Correct an award: its holder's name, date, what it was for, the citation, the show and the
     committee's decision, and where it is listed. Opens with the award as it stands. -->
<script setup lang="ts">
const props = defineProps<{ award: AwardRecord }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()

const form = reactive({ recipientName: '', awardedOn: '', awardedFor: '', citation: '', productionId: null as string | null, decidedOn: '', decisionNote: '', visibility: 'public' as AwardVisibility })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const visibilities = computed(() => (['public', 'members', 'hidden'] as const).map(v => ({ value: v, label: t(`awards.screens.visibility.${v}`) })))
watch(open, (now) => {
  if (!now) return
  const x = props.award
  Object.assign(form, { recipientName: x.recipientName, awardedOn: x.awardedOn, awardedFor: x.awardedFor ?? '', citation: x.citation ?? '', productionId: x.productionId, decidedOn: x.decidedOn ?? '', decisionNote: x.decisionNote ?? '', visibility: x.visibility })
  refusal.value = null
})
async function save() {
  refusal.value = null
  try {
    await $api(`/api/awards/awards/${props.award.id}` as string, { method: 'PATCH', body: { recipientName: form.recipientName.trim(), awardedOn: form.awardedOn, awardedFor: form.awardedFor.trim() || null, citation: form.citation.trim() || null, productionId: form.productionId, decidedOn: form.decidedOn || null, decisionNote: form.decisionNote.trim() || null, visibility: form.visibility } })
    open.value = false
    toast.add({ title: t('awards.screens.award.saved'), color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('awards.screens.award.correct')"
  >
    <template #body>
      <UForm
        id="awards-correct"
        ref="formEl"
        :state="form"
        :validate="() => needs({ recipientName: form.recipientName, awardedOn: form.awardedOn })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="recipientName"
          :label="t('awards.screens.issue.name')"
          :help="t('awards.screens.issue.name-help')"
          required
        >
          <UInput
            v-model="form.recipientName"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="awardedOn"
          :label="t('awards.screens.award.awarded-on')"
          required
        >
          <FieldDate v-model="form.awardedOn" />
        </UFormField>
        <UFormField
          name="awardedFor"
          :label="t('awards.screens.award.awarded-for')"
          :help="t('awards.screens.award.awarded-for-help')"
        >
          <UInput
            v-model="form.awardedFor"
            maxlength="200"
          />
        </UFormField>
        <UFormField
          name="citation"
          :label="t('awards.screens.award.citation')"
        >
          <UTextarea
            v-model="form.citation"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <AwardsDecisionFields
          v-model:production-id="form.productionId"
          v-model:decided-on="form.decidedOn"
          v-model:decision-note="form.decisionNote"
        />
        <UFormField
          name="visibility"
          :label="t('awards.screens.award.listed')"
          :help="t('awards.screens.award.listed-help')"
        >
          <USelect
            v-model="form.visibility"
            :items="visibilities"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="awards-correct"
        :loading="formEl?.loading"
        :label="t('awards.screens.award.save')"
      />
    </template>
  </UModal>
</template>
