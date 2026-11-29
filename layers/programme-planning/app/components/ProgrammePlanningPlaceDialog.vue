<!-- PP-04 and PP-12 from the keyboard: put an accepted entry in a space at a start or pencil a candidate,
     or move a draft placement or a pencil. Its length is the entry's running time; a move keeps it. -->
<script setup lang="ts">
import type { BoardSpace, PlaceTarget } from '../../shared/board'
import { writeFor } from '../utils/boardDrop'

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
  form.value = props.target.kind === 'move' || props.target.kind === 'move-pencil'
    ? { spaceId: props.target.spaceId, startsAt: props.target.startsAt }
    : { spaceId: props.spaces[0]?.id, startsAt: props.startsAt }
})
const items = computed(() => props.spaces.map(s => ({ value: s.id, label: s.venue === s.name ? s.name : `${s.name} (${s.venue})` })))

function save() {
  const target = props.target!
  const body = { spaceId: form.value.spaceId, startsAt: form.value.startsAt, version: props.version }
  const w = writeFor(target)
  return submit(
    () => $api(`/api/programme-planning/plans/${props.planId}${w.path}` as string, { method: w.method, body: { ...body, ...w.body } }),
    t(w.done, { title: target.title }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(`programme-planning.placement.${target?.kind ?? 'place'}-title`, { title: target?.title ?? '' })"
    :description="t(`programme-planning.placement.${target?.kind ?? 'place'}-description`)"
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
