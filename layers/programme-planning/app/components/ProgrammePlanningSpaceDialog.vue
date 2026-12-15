<!-- PP-23: one space's changeover and the tech features it offers. An empty changeover takes the
     setting; one below core's turnaround is read as the turnaround (W4). -->
<script setup lang="ts">
import type { PlanningSpaces, PlanningSpace } from '../../shared/spaces'

const { t } = useT()
const props = defineProps<{ space: PlanningSpace | null, rule: Pick<PlanningSpaces, 'changeoverMinutes' | 'turnaroundMinutes' | 'needs'> }>()
const emit = defineEmits<{ changed: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('changed'))
const { $api } = useNuxtApp()

const form = ref({ changeoverMinutes: null as number | null, featureIds: [] as string[] })
watch(open, (v) => {
  if (v && props.space) {
    form.value = { changeoverMinutes: props.space.changeoverMinutes, featureIds: [...props.space.featureIds] }
    refusal.value = null
  }
})
const help = computed(() => [
  t('programme-planning.spaces.changeover-help', { count: props.rule.changeoverMinutes }),
  props.rule.turnaroundMinutes ? t('programme-planning.spaces.turnaround-help', { count: props.rule.turnaroundMinutes }) : null,
].filter(Boolean).join(' '))

function save() {
  const space = props.space!
  return submit(
    () => $api(`/api/programme-planning/spaces/${space.id}` as string, { method: 'PATCH', body: form.value }),
    t('programme-planning.spaces.saved', { name: space.name }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.spaces.edit-title', { name: space?.name ?? '' })"
    :description="t('programme-planning.spaces.edit-description')"
  >
    <template #body>
      <UForm
        id="programme-planning-space"
        ref="formEl"
        :state="form"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="changeoverMinutes"
          :label="t('programme-planning.spaces.changeover')"
          :help="help"
        >
          <MinutesInput
            v-model="form.changeoverMinutes"
            :placeholder="rule.changeoverMinutes"
            :min="0"
            :max="720"
          />
        </UFormField>
        <UFormField
          name="featureIds"
          :label="t('programme-planning.spaces.features')"
          :help="t('programme-planning.spaces.features-help')"
        >
          <USelectMenu
            v-model="form.featureIds"
            :items="rule.needs"
            value-key="id"
            label-key="label"
            multiple
            :placeholder="t('programme-planning.spaces.no-features')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-space"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t('programme-planning.spaces.save')"
      />
    </template>
  </UModal>
</template>
