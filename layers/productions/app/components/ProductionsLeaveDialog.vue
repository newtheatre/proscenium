<!-- Someone leaving the team (PD-02): the date they left, and whether their credit goes too, for
     someone who dropped out before the run. The row is kept either way. -->
<script setup lang="ts">
import type { TeamRow } from '../../shared/productions'

const props = defineProps<{ productionId: string, member: TeamRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ left: [message: string, noLead: boolean] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ leftOn: undefined as string | undefined, removeCredit: false })

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  Object.assign(form, { leftOn: undefined, removeCredit: false })
})

async function leave() {
  const m = props.member
  if (!m) return
  refusal.value = null
  try {
    const { noLead } = await $api<{ noLead: boolean }>(`/api/productions/${encodeURIComponent(props.productionId)}/team/${m.teamMemberId}/leave` as string, { method: 'POST', body: { leftOn: form.leftOn, removeCredit: form.removeCredit } })
    open.value = false
    emit('left', t('productions.team.left-toast', { name: m.name }), noLead)
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="member ? t('productions.team.leave-title', { name: member.name, position: member.positionName }) : ''"
  >
    <template #body>
      <UForm
        id="productions-leave"
        ref="formEl"
        :state="form"
        class="space-y-4"
        novalidate
        @submit="leave"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="leftOn"
          :label="t('productions.team.left-on')"
          :help="t('productions.team.left-on-help')"
        >
          <FieldDate v-model="form.leftOn" />
        </UFormField>
        <UFormField
          v-if="member?.creditId"
          name="removeCredit"
          :help="t('productions.team.remove-credit-help')"
        >
          <UCheckbox
            v-model="form.removeCredit"
            :label="t('productions.team.remove-credit')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-leave"
        color="error"
        :label="t('productions.team.leave')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
