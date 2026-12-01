<!-- RH-20 (rule F1): asking the team for their availability over the rehearsal period by a date, with
     a message. Everyone on the team is asked once; Availability reminds them until it is closed. -->
<script setup lang="ts">
const props = defineProps<{ ask: (dueOn: string, message: string | null) => Promise<boolean>, refusal: ReturnType<typeof toRefusal> | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const form = reactive({ dueOn: '', message: '' })
const formEl = useFormRef('formEl')

watch(open, (now) => {
  if (now) Object.assign(form, { dueOn: '', message: '' })
})
async function save() {
  if (await props.ask(form.dueOn, form.message.trim() || null)) open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('rehearsals.availability.ask')"
    :description="t('rehearsals.availability.ask-help')"
  >
    <template #body>
      <UForm
        id="rehearsals-ask-team"
        ref="formEl"
        :state="form"
        :validate="() => needs({ dueOn: form.dueOn })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <UFormField
          :label="t('rehearsals.availability.due')"
          name="dueOn"
          required
        >
          <FieldDate v-model="form.dueOn" />
        </UFormField>
        <UFormField
          :label="t('rehearsals.availability.message')"
          :help="t('rehearsals.availability.message-help')"
          name="message"
        >
          <UTextarea
            v-model="form.message"
            :rows="3"
            :maxlength="1000"
          />
        </UFormField>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="rehearsals-ask-team"
        :loading="formEl?.loading"
        :label="t('rehearsals.availability.send')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('rehearsals.availability.not-now')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
