<!-- PP-04 from the keyboard: put an accepted entry in a space at a start, or move a draft placement.
     Its length is the entry's running time; a move keeps the length it has. -->
<script setup lang="ts">
import type { BoardSpace, PlaceTarget } from '../../shared/board'

const props = defineProps<{ planId: string, version: number, spaces: BoardSpace[], target: PlaceTarget | null, startsAt: number }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('saved'))
const form = ref({ spaceId: undefined as string | undefined, startsAt: null as number | null })

watch(open, (v) => {
  if (!v || !props.target) return
  refusal.value = null
  form.value = props.target.kind === 'move'
    ? { spaceId: props.target.spaceId, startsAt: props.target.startsAt }
    : { spaceId: props.spaces[0]?.id, startsAt: props.startsAt }
})
const items = computed(() => props.spaces.map(s => ({ value: s.id, label: s.venue === s.name ? s.name : `${s.name} (${s.venue})` })))

function save() {
  const target = props.target!
  const body = { spaceId: form.value.spaceId, startsAt: form.value.startsAt, version: props.version }
  return submit(
    () => target.kind === 'place'
      ? $api(`/api/programme-planning/plans/${props.planId}/placements` as string, { method: 'POST', body: { ...body, entryId: target.entryId } })
      : $api(`/api/programme-planning/plans/${props.planId}/placements/${target.performanceId}` as string, { method: 'PATCH', body }),
    t(target.kind === 'place' ? 'programme-planning.placement.placed' : 'programme-planning.placement.moved', { title: target.title }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(target?.kind === 'move' ? 'programme-planning.placement.move-title' : 'programme-planning.placement.place-title', { title: target?.title ?? '' })"
    :description="t(target?.kind === 'move' ? 'programme-planning.placement.move-description' : 'programme-planning.placement.place-description')"
  >
    <template #body>
      <RefusalNotice :refusal="refusal" />
      <UForm
        id="programme-planning-place"
        ref="formEl"
        :state="form"
        :validate="() => needs({ spaceId: form.spaceId, startsAt: form.startsAt })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <UFormField
          name="spaceId"
          :label="t('programme-planning.placement.space')"
        >
          <USelectMenu
            v-model="form.spaceId"
            :items="items"
            value-key="value"
          />
        </UFormField>
        <UFormField
          name="startsAt"
          :label="t('programme-planning.placement.starts')"
        >
          <FieldDateTime v-model="form.startsAt" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-place"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t(target?.kind === 'move' ? 'programme-planning.placement.move' : 'programme-planning.placement.place')"
      />
    </template>
  </UModal>
</template>
