<!-- The incident page's dialogues (Front of house specification, part 5, "Incident"): close with a
     note, reopen with a reason, add a comment, a person or a follow-up action. One is open at a time;
     the page opens it by setting `dialog`. -->
<script setup lang="ts">
export type IncidentDialog = 'close' | 'review' | 'reopen' | 'person' | 'action'
type Involvement = 'affected' | 'witness' | 'helped' | 'other'

const props = defineProps<{ incidentId: string, openActions: number }>()
const dialog = defineModel<IncidentDialog | null>('dialog', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()

const blank = () => ({ note: '', reason: '', comment: '', name: '', contact: '', involvement: 'affected' as Involvement, isChild: false, details: '', what: '', dueOn: null as string | null })
const form = ref(blank())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(dialog, (which) => {
  if (!which) return
  form.value = blank()
  refusal.value = null
})

const involvements = computed(() => (['affected', 'witness', 'helped', 'other'] as const).map(value => ({ value, label: t(`front-of-house.involvements.${value}`) })))
const title = computed(() => dialog.value ? t(`front-of-house.incident.dialog.${dialog.value}`) : '')
// Only the open dialogue's own required field is asked for; `true` stands for the others.
const validate = () => needs({
  note: dialog.value === 'close' ? form.value.note : true,
  reason: dialog.value === 'reopen' ? form.value.reason : true,
  comment: dialog.value === 'review' ? form.value.comment : true,
  what: dialog.value === 'action' ? form.value.what : true,
})
const text = (v: string) => v.trim() || null
const SENDS: Record<IncidentDialog, { path: string, done: string, body: (f: ReturnType<typeof blank>) => Record<string, unknown> }> = {
  close: { path: '/close', done: 'front-of-house.incident.closed', body: f => ({ note: f.note.trim() }) },
  reopen: { path: '/reopen', done: 'front-of-house.incident.reopened', body: f => ({ reason: f.reason.trim() }) },
  review: { path: '/review', done: 'front-of-house.incident.reviewed', body: f => ({ comment: text(f.comment) }) },
  person: { path: '/people', done: 'front-of-house.incident.person-added', body: f => ({ name: text(f.name), contact: text(f.contact), involvement: f.involvement, isChild: f.isChild, details: text(f.details) }) },
  action: { path: '/actions', done: 'front-of-house.incident.action-added', body: f => ({ what: f.what.trim(), dueOn: f.dueOn || null }) },
}
async function submit() {
  const send = SENDS[dialog.value!]
  refusal.value = null
  try {
    await write(`/api/front-of-house/incidents/${encodeURIComponent(props.incidentId)}${send.path}`, { method: 'POST', body: send.body(form.value) })
    toast.add({ title: t(send.done), color: 'success' })
    dialog.value = null
    emit('done')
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
    :title="title"
    @update:open="v => { if (!v) dialog = null }"
  >
    <template #body>
      <UForm
        id="front-of-house-incident-dialog"
        ref="dialogForm"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="dialog !== 'action'"
          class="text-sm text-muted"
        >
          {{ t('front-of-house.incident.standing-line') }}
        </p>
        <template v-if="dialog === 'close'">
          <UAlert
            v-if="openActions"
            color="warning"
            variant="subtle"
            icon="i-lucide-list-todo"
            :title="t('front-of-house.incident.actions-still-open', { count: openActions })"
            :description="t('front-of-house.incident.actions-still-open-help')"
          />
          <UFormField
            name="note"
            :label="t('front-of-house.incident.closing-note-label')"
            required
          >
            <UTextarea
              v-model="form.note"
              :rows="4"
              maxlength="2000"
            />
          </UFormField>
        </template>
        <UFormField
          v-if="dialog === 'reopen'"
          name="reason"
          :label="t('front-of-house.incident.reopen-reason')"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <UFormField
          v-if="dialog === 'review'"
          name="comment"
          :label="t('front-of-house.incident.comment')"
          required
        >
          <UTextarea
            v-model="form.comment"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <template v-if="dialog === 'person'">
          <UFormField
            name="name"
            :label="t('front-of-house.incident.person-name')"
          >
            <UInput
              v-model="form.name"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="contact"
            :label="t('front-of-house.incident.person-contact')"
          >
            <UInput
              v-model="form.contact"
              maxlength="200"
            />
          </UFormField>
          <UFormField
            name="involvement"
            :label="t('front-of-house.incident.involvement')"
          >
            <USelect
              v-model="form.involvement"
              :items="involvements"
              value-key="value"
            />
          </UFormField>
          <UCheckbox
            v-model="form.isChild"
            :label="t('front-of-house.incident.is-child')"
          />
          <UFormField
            name="details"
            :label="t('front-of-house.incident.welfare')"
            :help="t('front-of-house.incident.welfare-help')"
          >
            <UTextarea
              v-model="form.details"
              :rows="3"
              maxlength="2000"
            />
          </UFormField>
        </template>
        <template v-if="dialog === 'action'">
          <UFormField
            name="what"
            :label="t('front-of-house.incident.action-what')"
            required
          >
            <UInput
              v-model="form.what"
              maxlength="300"
            />
          </UFormField>
          <UFormField
            name="dueOn"
            :label="t('front-of-house.incident.action-due')"
          >
            <FieldDate v-model="form.dueOn" />
          </UFormField>
        </template>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        :loading="dialogForm?.loading"
        form="front-of-house-incident-dialog"
        :disabled="dialog === 'close' && openActions > 0"
        :label="title"
      />
    </template>
  </UModal>
</template>
