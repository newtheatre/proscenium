<!-- P4 from the keyboard: an accepted entry put in one of the plan's offered slots, one draft at each
     of the slot's times up to what it still wants. A full slot cannot be chosen. -->
<script setup lang="ts">
import type { OfferedSlot } from '../../shared/slots'

const { $api } = useNuxtApp()
const { t } = useT()
const props = defineProps<{ planId: string, version: number, slots: OfferedSlot[], entry: { id: string, title: string } | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('saved'))
const form = ref({ slotId: undefined as string | undefined })
watch(open, (v) => {
  if (!v) return
  refusal.value = null
  form.value = { slotId: props.slots.find(s => s.taken < s.takes)?.id }
})
const items = computed(() => props.slots.map(s => ({ value: s.id, label: `${s.label} (${t('programme-planning.slot.taken', { taken: s.taken, takes: s.takes })})`, disabled: s.taken >= s.takes })))

function save() {
  return submit(
    () => $api(`/api/programme-planning/plans/${props.planId}/slots/${form.value.slotId}/place` as string, { method: 'POST', body: { entryId: props.entry!.id, version: props.version } }),
    t('programme-planning.slot.placed', { title: props.entry!.title }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.slot.place-title', { title: entry?.title ?? '' })"
    :description="t('programme-planning.slot.place-description')"
  >
    <template #body>
      <UForm
        id="programme-planning-slot-place"
        ref="formEl"
        :state="form"
        :validate="() => needs({ slotId: form.slotId })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="slotId"
          :label="t('programme-planning.slot.choose')"
        >
          <USelect
            v-model="form.slotId"
            :items="items"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-slot-place"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t('programme-planning.slot.place')"
      />
    </template>
  </UModal>
</template>
