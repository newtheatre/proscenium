<!-- Challenge a result (EL-25, rule D3): words for the returning officer's inbox, which the log never keeps. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { ContestResult } from '../../shared/views'
import { challengeInput } from '../../server/input'

const props = defineProps<{ result: ContestResult | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ challenged: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const challengeForm = useFormRef('challengeForm')
const state = reactive({ text: '' })
watch(open, (now) => {
  if (now) state.text = ''
})

async function submit() {
  if (!props.result || !await send(`/api/elections/results/${encodeURIComponent(props.result.resultId)}/challenge`, { ...state }, { form: challengeForm.value })) return
  toast.add({ title: t('elections.challenge.done'), color: 'success' })
  open.value = false
  emit('challenged')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('elections.challenge.title', { contest: result?.title ?? '' })"
    :description="t('elections.challenge.description')"
  >
    <template #body>
      <UForm
        id="elections-challenge"
        ref="challengeForm"
        :schema="challengeInput"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="text"
          :label="t('elections.challenge.text')"
          :help="t('elections.challenge.text-help')"
          required
        >
          <UTextarea
            v-model="state.text"
            :maxlength="LIMITS.challenge"
            :rows="5"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('elections.challenge.keep')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="elections-challenge"
          :loading="challengeForm?.loading"
          :label="t('elections.challenge.submit')"
        />
      </div>
    </template>
  </UModal>
</template>
