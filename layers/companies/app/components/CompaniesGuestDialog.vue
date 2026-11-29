<!-- Naming a guest for one performance (CO-27, rules L2 and L3): their tickets are issued at once and
     sent to the address given, by the box office's usual email. -->
<script setup lang="ts">
const props = defineProps<{ allocationId: string, left: number, when: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ named: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ name: '', email: '', places: 1 as number | null })
const formRef = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formEl')

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  Object.assign(form, { name: '', email: '', places: 1 })
})

async function submit() {
  refusal.value = null
  try {
    await $api(`/api/companies/allocations/${props.allocationId}/guests` as string, { method: 'POST', body: { ...form } })
    emit('named', t('companies.guests.named', { name: form.name }))
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formRef.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('companies.guests.name-title')"
    :description="t('companies.guests.name-description', { when })"
  >
    <template #body>
      <UForm
        id="company-guest"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name, email: form.email, places: form.places })"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('companies.field.person-name')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="120"
            autocomplete="off"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('companies.field.email')"
          :help="t('companies.guests.email-help')"
          required
        >
          <UInput
            v-model="form.email"
            type="email"
            maxlength="254"
            autocomplete="off"
          />
        </UFormField>
        <UFormField
          name="places"
          :label="t('companies.guests.places')"
          :help="t('companies.guests.places-help', { left })"
          required
        >
          <FieldNumber
            v-model="form.places"
            :min="1"
            :max="left"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="company-guest"
        :label="t('companies.guests.name-button')"
      />
    </template>
  </UModal>
</template>
