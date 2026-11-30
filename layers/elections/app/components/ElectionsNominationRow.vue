<!-- One nomination for the returning officer (screen 14b): who stands and as what name, its state,
     the manifesto, and Valid or Reject with the reason inline, shown to the nominee only (N5). -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { NominationView } from '../../shared/views'
import { decideInput } from '../../server/input'

const props = defineProps<{ nomination: NominationView, decidable: boolean }>()
const emit = defineEmits<{ decided: [] }>()

const { t } = useT()
const toast = useToast()
const { nominationStatus, supportersLine } = useElectionWords()
const { send, refusal } = useElectionsAct()
const rejectForm = useFormRef('rejectForm')
const rejecting = ref(false)
const state = reactive({ decision: 'rejected' as const, reason: '' })
const path = computed(() => `/api/elections/nominations/${encodeURIComponent(props.nomination.id)}/decide`)

async function decide(body: { decision: 'valid' } | { decision: 'rejected', reason: string }) {
  if (!await send(path.value, body, { form: rejectForm.value })) return
  toast.add({ title: t(body.decision === 'valid' ? 'elections.nominations.made-valid' : 'elections.nominations.rejected-done', { name: props.nomination.ballotName }), color: 'success' })
  rejecting.value = false
  emit('decided')
}
</script>

<template>
  <RecordListItem
    :name="nomination.ballotName"
    :description="nomination.name === nomination.ballotName ? undefined : nomination.name"
    align="start"
  >
    <StatusBadge v-bind="nominationStatus(nomination.state)" />
    <template #below>
      <div class="space-y-3 px-4 pb-3">
        <p
          v-if="nomination.rejectionReason"
          class="text-sm"
        >
          {{ t('elections.nominations.reason', { reason: nomination.rejectionReason }) }}
        </p>
        <p
          v-if="nomination.supporters.length"
          class="text-sm text-muted"
        >
          {{ supportersLine(nomination.supporters) }}
        </p>
        <details v-if="nomination.manifesto">
          <summary class="cursor-pointer text-sm font-medium">
            {{ t('elections.nominations.manifesto') }}
          </summary>
          <p class="mt-2 text-sm whitespace-pre-line">
            {{ nomination.manifesto }}
          </p>
        </details>
        <RefusalNotice :refusal="refusal" />
        <div
          v-if="decidable && !rejecting"
          class="flex flex-wrap gap-2"
        >
          <UButton
            v-if="nomination.state !== 'valid'"
            icon="i-lucide-check"
            color="success"
            variant="soft"
            loading-auto
            :label="t('elections.nominations.valid')"
            :aria-label="t('elections.nominations.valid-for', { name: nomination.ballotName })"
            @click="decide({ decision: 'valid' })"
          />
          <UButton
            v-if="nomination.state !== 'rejected'"
            icon="i-lucide-x"
            color="error"
            variant="soft"
            :label="t('elections.nominations.reject')"
            :aria-label="t('elections.nominations.reject-for', { name: nomination.ballotName })"
            @click="rejecting = true"
          />
        </div>
        <UForm
          v-if="rejecting"
          ref="rejectForm"
          :schema="decideInput"
          :state="state"
          class="space-y-3"
          novalidate
          @submit="decide({ decision: 'rejected', reason: state.reason })"
        >
          <UFormField
            name="reason"
            :label="t('elections.nominations.reject-reason')"
            :help="t('elections.nominations.reject-help')"
            required
          >
            <UTextarea
              v-model="state.reason"
              :maxlength="LIMITS.reason"
              :rows="2"
            />
          </UFormField>
          <div class="flex gap-2">
            <UButton
              type="submit"
              color="error"
              loading-auto
              :label="t('elections.nominations.reject')"
            />
            <UButton
              color="neutral"
              variant="ghost"
              :label="t('elections.nominations.keep')"
              @click="rejecting = false"
            />
          </div>
        </UForm>
      </div>
    </template>
  </RecordListItem>
</template>
