<!-- Add or change an agenda item (GV-23.2): its title, who presents it (a post, a person or nobody),
     notes for those running the meeting, and whether it is for members only (M8). -->
<script setup lang="ts">
import { MEETING_LIMITS } from '../../shared/governance'
import type { MeetingItem } from '../../shared/governance'

const props = defineProps<{ meetingId: string, bodyId: string, item: MeetingItem | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
type By = 'none' | 'post' | 'person'
const blank = () => ({ title: '', notes: '', reserved: false, by: 'none' as By, presenterPostId: undefined as string | undefined, presenterAccountId: undefined as string | undefined })
const form = reactive(blank())
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  const i = props.item
  Object.assign(form, i
    ? { title: i.title, notes: i.notes ?? '', reserved: i.reserved, by: i.presenterPostId ? 'post' : i.presenterAccountId ? 'person' : 'none', presenterPostId: i.presenterPostId ?? undefined, presenterAccountId: i.presenterAccountId ?? undefined }
    : blank())
})
const { path: optionsPath, postItems } = useMeetingOptions(() => props.bodyId, open)
const postName = computed(() => `${t('governance.agenda.presenter-post')}: ${postItems.value.find(p => p.value === form.presenterPostId)?.label ?? ''}`)
const byItems = computed(() => (['none', 'post', 'person'] as const).map(value => ({ value, label: t(`governance.agenda.presented-by.${value}`) })))
const validate = () => needs({ title: form.title.trim(), ...(form.by === 'post' ? { presenterPostId: form.presenterPostId } : {}), ...(form.by === 'person' ? { presenterAccountId: form.presenterAccountId } : {}) })

async function save() {
  const fields = {
    title: form.title.trim(), notes: form.notes.trim(), reserved: form.reserved,
    presenterPostId: form.by === 'post' ? form.presenterPostId : null, presenterAccountId: form.by === 'person' ? form.presenterAccountId : null,
  }
  const base = `/api/governance/meetings/${encodeURIComponent(props.meetingId)}/items`
  const done = props.item
    ? await act(`${base}/${encodeURIComponent(props.item.id)}`, { method: 'PATCH', body: fields }, formEl.value)
    : await act(base, { method: 'POST', body: fields }, formEl.value)
  if (!done) return
  finish(t(props.item ? 'governance.agenda.saved' : 'governance.agenda.added', { title: fields.title }))
  emit('saved')
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t(item ? 'governance.agenda.edit' : 'governance.agenda.add')"
  >
    <template #body>
      <UForm
        id="governance-agenda-item-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="title"
          :label="t('governance.agenda.title')"
          required
        >
          <UInput
            v-model="form.title"
            :maxlength="MEETING_LIMITS.title"
          />
        </UFormField>
        <UFormField
          name="by"
          :label="t('governance.agenda.presenter')"
        >
          <URadioGroup
            v-model="form.by"
            :items="byItems"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="form.by === 'post'"
          name="presenterPostId"
          :label="t('governance.agenda.presenter-post')"
          required
        >
          <USelectMenu
            v-model="form.presenterPostId"
            value-key="value"
            :items="postItems"
            :aria-label="postName"
          />
        </UFormField>
        <UFormField
          v-if="form.by === 'person'"
          name="presenterAccountId"
          :label="t('governance.agenda.presenter-person')"
          required
        >
          <PersonPicker
            v-model="form.presenterAccountId"
            :endpoint="optionsPath"
          />
        </UFormField>
        <UFormField
          name="notes"
          :label="t('governance.agenda.notes')"
          :help="t('governance.agenda.notes-help')"
        >
          <UTextarea
            v-model="form.notes"
            :rows="4"
            :maxlength="MEETING_LIMITS.notes"
            autoresize
          />
        </UFormField>
        <UFormField
          name="reserved"
          :help="t('governance.agenda.reserved-help')"
        >
          <UCheckbox
            v-model="form.reserved"
            :label="t('governance.agenda.reserved')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-agenda-item-form"
        :busy="busy"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
