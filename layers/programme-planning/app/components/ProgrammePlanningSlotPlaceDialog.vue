<!-- P4 from the keyboard: an accepted entry put in one of the plan's offered slots, one draft at each
     of the slot's times up to what it still wants; a full slot cannot be chosen. A candidate is pencilled
     there instead, and pencils never fill a slot. -->
<script setup lang="ts">
import type { OfferedSlot } from '../../shared/slots'

const { $api } = useNuxtApp()
const { t } = useT()
const props = defineProps<{ planId: string, version: number, slots: OfferedSlot[], entry: { id: string, title: string, pencil?: boolean } | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('saved'))
const form = ref({ slotId: undefined as string | undefined })
watch(open, (v) => {
  if (!v) return
  refusal.value = null
  form.value = { slotId: props.slots.find(s => props.entry?.pencil || s.taken < s.takes)?.id }
})
const pencil = computed(() => !!props.entry?.pencil)
const items = computed(() => props.slots.map(s => ({ value: s.id, label: `${s.label} (${t('programme-planning.slot.taken', { taken: s.taken, takes: s.takes })})`, disabled: !pencil.value && s.taken >= s.takes })))

function save() {
  return submit(
    () => $api(`/api/programme-planning/plans/${props.planId}/slots/${form.value.slotId}/${pencil.value ? 'pencil' : 'place'}` as string, { method: 'POST', body: { entryId: props.entry!.id, version: props.version } }),
    t(pencil.value ? 'programme-planning.pencil.pencilled' : 'programme-planning.slot.placed', { title: props.entry!.title }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(pencil ? 'programme-planning.slot.pencil-title' : 'programme-planning.slot.place-title', { title: entry?.title ?? '' })"
    :description="t(pencil ? 'programme-planning.slot.pencil-description' : 'programme-planning.slot.place-description')"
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
