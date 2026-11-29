<!-- Adding or changing a rights holder (S11, PD-20). -->
<script setup lang="ts">
import type { HolderRow } from '../../shared/rights'

const props = defineProps<{ holder: HolderRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ name: '', website: '', licensingEmail: '', note: '' })
const { formEl, refusal, submit } = useDialogSave(open, () => {
  const h = props.holder
  Object.assign(form, { name: h?.name ?? '', website: h?.website ?? '', licensingEmail: h?.licensingEmail ?? '', note: h?.note ?? '' })
})

const save = () => submit(async (key) => {
  const body = { name: form.name.trim(), website: form.website.trim() || null, licensingEmail: form.licensingEmail.trim() || null, note: form.note.trim() || null }
  if (props.holder) await $api(`/api/productions/rights-holders/${props.holder.id}` as string, { method: 'PATCH', body })
  else await $api('/api/productions/rights-holders', { method: 'POST', headers: { 'idempotency-key': key }, body })
  emit('saved', t('productions.holders.saved', { name: body.name }))
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="holder ? t('productions.holders.edit', { name: holder.name }) : t('productions.holders.new')"
  >
    <template #body>
      <UForm
        id="productions-holder"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name.trim() })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('productions.holders.name')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="licensingEmail"
          :label="t('productions.holders.email')"
        >
          <UInput
            v-model="form.licensingEmail"
            type="email"
          />
        </UFormField>
        <UFormField
          name="website"
          :label="t('productions.holders.website')"
        >
          <UInput
            v-model="form.website"
            type="url"
            placeholder="https://"
          />
        </UFormField>
        <UFormField
          name="note"
          :label="t('productions.holders.note')"
        >
          <UTextarea
            v-model="form.note"
            maxlength="1000"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-holder"
        :label="t('productions.holders.save')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
