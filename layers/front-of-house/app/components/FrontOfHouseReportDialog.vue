<!-- A night report's window: a note (an addendum once signed off), or signing off, which first asks who
     did not come. The refusal is the page's, shown here too. -->
<script setup lang="ts">
type Topic = 'audience' | 'building' | 'show' | 'staffing' | 'other'
export interface ReportForDialog {
  state: 'draft' | 'signed_off'
  unresolved: { people: { assignmentId: string, accountId: string, state: string, duty: string, arrived: boolean }[], openChecklists: string[], missingTimings: string[] } | null
  names: Record<string, string>
}

const dialog = defineModel<'note' | 'sign-off' | null>('dialog', { required: true })
const refusal = defineModel<Refusal | null>('refusal', { required: true })
// base: the report's address in the API, which notes and signing off write under.
const props = defineProps<{ report: ReportForDialog, base: string, refresh: () => Promise<unknown> }>()

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()

const noteForm = ref({ topic: 'other' as Topic, body: '' })
const noShows = ref<string[]>([])
const topics = computed(() => (['audience', 'building', 'show', 'staffing', 'other'] as const).map(value => ({ value, label: t(`front-of-house.report.topic.${value}`) })))
watch(dialog, (which) => {
  if (!which) return
  noteForm.value = { topic: 'other', body: '' }
  // Once anyone was marked arrived, the rest start as not come (they can be unticked).
  const people = props.report.unresolved?.people ?? []
  noShows.value = people.some(p => p.arrived) ? people.filter(p => !p.arrived).map(p => p.assignmentId) : []
}, { immediate: true })
async function submit() {
  refusal.value = null
  try {
    if (dialog.value === 'note') {
      await write(`${props.base}/notes`, { method: 'POST', body: { topic: noteForm.value.topic, body: noteForm.value.body.trim() } })
      toast.add({ title: t(props.report.state === 'signed_off' ? 'front-of-house.report.addendum-added' : 'front-of-house.report.note-added'), color: 'success' })
    }
    else {
      await write(`${props.base}/sign-off`, { method: 'POST', body: { noShows: noShows.value } })
      toast.add({ title: t('front-of-house.report.signed'), color: 'success' })
    }
    dialog.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const dialogForm = useFormRef('dialogForm')
</script>

<template>
  <UModal
    :open="dialog !== null"
    :title="dialog === 'sign-off' ? t('front-of-house.report.sign-off') : report.state === 'signed_off' ? t('front-of-house.report.add-addendum') : t('front-of-house.report.add-note')"
    @update:open="v => { if (!v) dialog = null }"
  >
    <template #body>
      <UForm
        id="front-of-house-report-dialog"
        ref="dialogForm"
        class="space-y-4"
        :state="{ noteForm, noShows }"
        :validate="() => needs({ body: dialog === 'note' ? noteForm.body : true })"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <template v-if="dialog === 'note'">
          <UFormField :label="t('front-of-house.report.topic-label')">
            <USelect
              v-model="noteForm.topic"
              :items="topics"
              value-key="value"
            />
          </UFormField>
          <UFormField
            name="body"
            :label="t('front-of-house.report.note-body')"
            required
          >
            <UTextarea
              v-model="noteForm.body"
              :rows="4"
              maxlength="2000"
            />
          </UFormField>
        </template>
        <template v-else-if="report.unresolved">
          <p
            v-if="report.unresolved.missingTimings.length"
            class="text-sm"
          >
            {{ t('front-of-house.report.missing-timings', { timings: report.unresolved.missingTimings.map(k => t(`front-of-house.timings.${k}`)).join(', ') }) }}
          </p>
          <p
            v-if="report.unresolved.openChecklists.length"
            class="text-sm"
          >
            {{ t('front-of-house.report.open-checklists', { count: report.unresolved.openChecklists.length }) }}
          </p>
          <UCheckboxGroup
            v-if="report.unresolved.people.length"
            v-model="noShows"
            :legend="t('front-of-house.report.no-shows')"
            :description="t('front-of-house.report.no-shows-help')"
            :items="report.unresolved.people.map(p => ({ value: p.assignmentId, label: `${report.names[p.accountId] ?? ''} (${p.duty})`, description: t(p.arrived ? 'front-of-house.report.arrived' : 'front-of-house.report.not-marked-arrived') }))"
          />
          <p class="text-sm text-muted">
            {{ t('front-of-house.report.sign-off-final') }}
          </p>
        </template>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        :loading="dialogForm?.loading"
        form="front-of-house-report-dialog"
        :label="dialog === 'sign-off' ? t('front-of-house.report.sign-off') : t('front-of-house.save')"
      />
    </template>
  </UModal>
</template>
