<script setup lang="ts">
import { sampleSchema } from '../../../../server/sample-schema'

definePageMeta({ layout: 'console' })

const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const start = { name: 'Hamlet', email: '', quantity: 2 }
const state = reactive({ ...start })
const formEl = useFormRef('handForm')
const refusal = ref<RefusalView | null>(null)
const dirty = computed(() => JSON.stringify(state) !== JSON.stringify(start))

async function save() {
  refusal.value = null
  try {
    await $api('/api/gallery/save', { method: 'POST', body: { ...state } })
    Object.assign(start, state)
    await navigateTo('/console/gallery/list')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <FormFrame
    title="Sample hand-built form"
    submit-label="Save booking"
    :dirty="dirty"
    :submitting="formEl?.loading"
    :refusal="refusal"
    :trail="[{ label: 'Sample list', to: '/console/gallery/list' }]"
    return-to="/console/gallery/list"
  >
    <template #default="{ formId, onError }">
      <UForm
        :id="formId"
        ref="handForm"
        :schema="sampleSchema"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="save"
        @error="onError"
      >
        <UFormField
          name="name"
          label="Name"
        >
          <UInput v-model="state.name" />
        </UFormField>
        <UFormField
          name="email"
          label="Email address"
        >
          <UInput
            v-model="state.email"
            type="email"
          />
        </UFormField>
        <UFormField
          name="quantity"
          label="Quantity"
        >
          <UInputNumber v-model="state.quantity" />
        </UFormField>
      </UForm>
    </template>
  </FormFrame>
</template>
