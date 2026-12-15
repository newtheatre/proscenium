<!-- A production template's name (S11, PD-11), asked when one is made and when it is renamed. `save`
     sends it; a refusal shows on the field and the dialog stays open. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/productions'

const props = defineProps<{ title: string, submitLabel: string, name?: string, save: (name: string, idempotency: string) => Promise<unknown> }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const form = reactive({ name: '' })
const { formEl, refusal, submit } = useDialogSave(open, () => { form.name = props.name ?? '' })
const send = () => submit(key => props.save(form.name.trim(), key))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
  >
    <template #body>
      <UForm
        id="productions-template-name"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name.trim() })"
        class="space-y-4"
        novalidate
        @submit="send"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('productions.positions.name')"
          required
        >
          <UInput
            v-model="form.name"
            :maxlength="LIMITS.templateName"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-template-name"
        :label="submitLabel"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
