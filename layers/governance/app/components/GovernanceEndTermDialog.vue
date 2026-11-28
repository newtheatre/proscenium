<!-- End a term (GV-03.1, GV-03.4): why, from the fixed list, and the last day in office. "Recorded in
     error" takes no day: the term is taken out of history as if it never held office. -->
<script setup lang="ts">
import { END_REASONS } from '../../shared/governance'
import type { EndReason } from '../../shared/governance'

export interface EndingTerm { termId: string, name: string, post: string, startsOn?: string, endsOn?: string | null }

const props = defineProps<{ term: EndingTerm | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const form = reactive({ reason: 'resigned' as EndReason, endedOn: '' })
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => Object.assign(form, { reason: 'resigned', endedOn: '' }))
// Resigning is the holder's own act; staff record it for them with this reason.
const reasons = END_REASONS.map(value => ({ value, label: t(`governance.end-reasons.${value}`) }))
const inError = computed(() => form.reason === 'recorded-in-error')

async function save() {
  if (!props.term) return
  const body = { reason: form.reason, endedOn: inError.value ? props.term.startsOn ?? form.endedOn : form.endedOn }
  if (!await act(`/api/governance/terms/${encodeURIComponent(props.term.termId)}/end`, { method: 'POST', body }, formEl.value)) return
  finish(t(inError.value ? 'governance.end-form.removed' : 'governance.end-form.ended', { name: props.term.name, post: props.term.post }))
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.end-form.title', { name: term?.name ?? '', post: term?.post ?? '' })"
  >
    <template #body>
      <UForm
        id="governance-end-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="() => inError ? [] : needs({ endedOn: form.endedOn })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="reason"
          :label="t('governance.end-form.reason')"
          :help="t(`governance.end-reasons.${form.reason}-help`)"
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
          />
        </UFormField>
        <UFormField
          v-if="!inError"
          name="endedOn"
          :label="t('governance.end-form.last-day')"
          :help="t('governance.end-form.last-day-help')"
          required
        >
          <FieldDate
            v-model="form.endedOn"
            :min="term?.startsOn"
            :max="term?.endsOn ?? undefined"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('governance.form.cancel')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="governance-end-form"
          color="error"
          :loading="busy"
          :label="t(inError ? 'governance.end-form.remove' : 'governance.end-form.end')"
        />
      </div>
    </template>
  </UModal>
</template>
