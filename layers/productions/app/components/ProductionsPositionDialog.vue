<!-- Adding or editing a position (S10, PD-01): its name, production department, whether it leads, how
     it is credited, whether it is credited by character, and the training it needs (PD-42). -->
<script setup lang="ts">
import type { PositionRow } from '../../shared/productions'

interface Choice { id: string, label: string }
const props = defineProps<{ position: PositionRow | null, departments: Choice[], sections: Choice[], requirementOptions: { value: string, label: string }[], requirementLabels: Record<string, string> }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const form = reactive({ name: '', departmentTermId: undefined as string | undefined, lead: false, creditRole: '', creditSectionTermId: undefined as string | undefined, perCharacter: false, requirements: [] as string[] })
const items = (list: Choice[]) => list.map(c => ({ value: c.id, label: c.label }))
const { formEl, refusal, submit } = useDialogForm(open, () => {
  const p = props.position
  Object.assign(form, {
    name: p?.name ?? '',
    departmentTermId: p?.departmentTermId,
    lead: p?.lead ?? false,
    creditRole: p?.creditRole ?? '',
    creditSectionTermId: p?.creditSectionTermId ?? undefined,
    perCharacter: p?.perCharacter ?? false,
    requirements: [...(p?.requirements ?? [])],
  })
})

const save = () => submit(async (key) => {
  const body = { name: form.name.trim(), departmentTermId: form.departmentTermId, lead: form.lead, creditRole: form.creditRole.trim() || null, creditSectionTermId: form.creditSectionTermId ?? null, perCharacter: form.perCharacter, requirements: form.requirements }
  if (props.position) await $api(`/api/productions/positions/${props.position.id}` as string, { method: 'PATCH', body })
  else await $api('/api/productions/positions', { method: 'POST', headers: { 'idempotency-key': key }, body })
  toast.add({ title: t('productions.positions.saved', { name: body.name }), color: 'success' })
  emit('saved')
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="position ? t('productions.positions.edit', { name: position.name }) : t('productions.positions.new')"
  >
    <template #body>
      <UForm
        id="productions-position"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name, departmentTermId: form.departmentTermId })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('productions.positions.name')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="60"
          />
        </UFormField>
        <UFormField
          name="departmentTermId"
          :label="t('productions.positions.department')"
          required
        >
          <USelectMenu
            v-model="form.departmentTermId"
            :items="items(departments)"
            value-key="value"
          />
        </UFormField>
        <UFormField
          name="lead"
          :help="t('productions.positions.lead-help')"
        >
          <UCheckbox
            v-model="form.lead"
            :label="t('productions.positions.lead')"
          />
        </UFormField>
        <UFormField
          name="perCharacter"
          :help="t('productions.positions.per-character-help')"
        >
          <UCheckbox
            v-model="form.perCharacter"
            :label="t('productions.positions.per-character')"
          />
        </UFormField>
        <UFormField
          name="creditRole"
          :label="t('productions.positions.credit-role')"
          :help="t('productions.positions.credit-role-help')"
        >
          <UInput
            v-model="form.creditRole"
            maxlength="120"
            :placeholder="form.name"
          />
        </UFormField>
        <UFormField
          name="creditSectionTermId"
          :label="t('productions.positions.credit-section')"
        >
          <USelect
            v-model="form.creditSectionTermId"
            :items="items(sections)"
          />
        </UFormField>
        <UFormField
          v-if="requirementOptions.length"
          name="requirements"
          :label="t('productions.positions.requirements')"
          :help="t('productions.positions.requirements-help')"
        >
          <USelectMenu
            v-model="form.requirements"
            :items="requirementOptions"
            value-key="value"
            multiple
            :placeholder="t('productions.positions.requirements-none')"
          />
        </UFormField>
        <p
          v-else-if="form.requirements.length"
          class="text-sm text-muted"
        >
          {{ t('productions.positions.requirements-off', { what: form.requirements.map(r => requirementLabels[r] ?? r).join(', ') }) }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-position"
        :label="t('productions.positions.save')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
