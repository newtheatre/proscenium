<!-- A show of hands on a motion (EL-29, C7): the three figures, recorded as a new tally each time,
     so a correction is simply entered again; the result uses the latest. -->
<script setup lang="ts">
import { tallyInput } from '../../server/input'
import type { DeskContest } from '../../shared/views'

const props = defineProps<{ contest: DeskContest, open: boolean }>()
const emit = defineEmits<{ recorded: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const tallyForm = useFormRef('tallyForm')
const state = reactive({ for: props.contest.tally?.for ?? 0, against: props.contest.tally?.against ?? 0, abstain: props.contest.tally?.abstain ?? 0 })
const FIELDS = ['for', 'against', 'abstain'] as const

async function submit() {
  if (!await send(`/api/elections/contests/${encodeURIComponent(props.contest.id)}/tally`, { ...state }, { form: tallyForm.value })) return
  toast.add({ title: t('elections.desk.tally-recorded'), color: 'success' })
  emit('recorded')
}
</script>

<template>
  <PageSection
    :title="contest.title"
    :description="contest.tally ? t('elections.desk.tally-latest', contest.tally) : t('elections.desk.tally-none')"
  >
    <UForm
      ref="tallyForm"
      :schema="tallyInput"
      :state="state"
      class="flex flex-wrap items-end gap-3"
      novalidate
      @submit="submit"
    >
      <RefusalNotice
        :refusal="refusal"
        class="w-full"
      />
      <UFormField
        v-for="field in FIELDS"
        :key="field"
        :name="field"
        :label="t(`elections.desk.hands.${field}`)"
      >
        <FieldNumber
          v-model="state[field]"
          :min="0"
          :disabled="!open"
        />
      </UFormField>
      <UButton
        type="submit"
        :disabled="!open"
        :loading="tallyForm?.loading"
        :label="t('elections.desk.record-tally')"
      />
    </UForm>
  </PageSection>
</template>
