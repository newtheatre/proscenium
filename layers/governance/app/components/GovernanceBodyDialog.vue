<!-- New body and Edit body (GV-01.1): a name, a line for the public page and whether the public page
     shows it. -->
<script setup lang="ts">
import type { BodyRow } from '../../shared/governance'

const props = defineProps<{ body?: BodyRow }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [bodyId: string] }>()
const form = reactive({ name: '', description: '', listed: true })
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () =>
  Object.assign(form, { name: props.body?.name ?? '', description: props.body?.description ?? '', listed: props.body?.listed ?? true }))

async function save() {
  const body = { name: form.name.trim(), description: form.description.trim(), listed: form.listed }
  const done = props.body
    ? await act(`/api/governance/bodies/${encodeURIComponent(props.body.id)}`, { method: 'PATCH', body }, formEl.value)
    : await act<{ id: string }>('/api/governance/bodies', { method: 'POST', body }, formEl.value)
  if (!done) return
  finish(t('governance.body-form.saved', { name: body.name }))
  emit('saved', 'id' in done ? done.id : props.body!.id)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(body ? 'governance.body-form.edit' : 'governance.body-form.new')"
  >
    <template #body>
      <UForm
        id="governance-body-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ name: form.name })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('governance.body-form.name')"
          :help="t('governance.body-form.name-help')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="60"
          />
        </UFormField>
        <UFormField
          name="description"
          :label="t('governance.body-form.description')"
          :help="t('governance.body-form.description-help')"
        >
          <UTextarea
            v-model="form.description"
            :rows="3"
            maxlength="500"
          />
        </UFormField>
        <UCheckbox
          v-model="form.listed"
          :label="t('governance.body-form.listed')"
          :description="t('governance.body-form.listed-help')"
        />
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('governance.form.cancel')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="governance-body-form"
          :loading="busy"
          :label="t('governance.form.save')"
        />
      </div>
    </template>
  </UModal>
</template>
