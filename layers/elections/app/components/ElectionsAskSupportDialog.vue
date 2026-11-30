<!-- Ask for support (EL-13, N4): the nominee asks someone, by the address they sign in with, to
     propose or second them; only the kinds the contest needs are offered. -->
<script setup lang="ts">
import type { MyNomination, SupporterKind } from '../../shared/views'
import { supportInput } from '../../server/input'

const props = defineProps<{ nomination: MyNomination }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ asked: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const askForm = useFormRef('askForm')
const kinds = computed(() => ([['proposer', props.nomination.proposersNeeded], ['seconder', props.nomination.secondersNeeded]] as const)
  .filter(([, needed]) => needed > 0)
  .map(([value]) => ({ value, label: t(`elections.support.kinds.${value}`) })))
const state = reactive<{ kind: SupporterKind | undefined, email: string }>({ kind: undefined, email: '' })
watch(open, (now) => {
  if (now) Object.assign(state, { kind: kinds.value.length === 1 ? kinds.value[0]!.value : undefined, email: '' })
})

async function submit() {
  if (!await send(`/api/elections/nominations/${encodeURIComponent(props.nomination.id)}/supporters`, { ...state }, { form: askForm.value })) return
  toast.add({ title: t('elections.support.asked'), color: 'success' })
  open.value = false
  emit('asked')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('elections.support.ask-title', { contest: nomination.contest })"
    :description="t('elections.support.ask-description')"
  >
    <template #body>
      <UForm
        id="elections-ask-support"
        ref="askForm"
        :schema="supportInput"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('elections.support.kind')"
          required
        >
          <URadioGroup
            v-model="state.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('elections.nominate.email')"
          :help="t('elections.support.email-help')"
          required
        >
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="off"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('elections.support.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="elections-ask-support"
          :loading="askForm?.loading"
          :label="t('elections.support.ask-submit')"
        />
      </div>
    </template>
  </UModal>
</template>
