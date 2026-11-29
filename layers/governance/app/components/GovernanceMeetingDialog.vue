<!-- New meeting and Edit details (GV-23.1): which body, what kind, its title, when it starts and ends,
     and where: one of our spaces or a place in words, and a link for those joining online. -->
<script setup lang="ts">
import { MEETING_KINDS, MEETING_LIMITS } from '../../shared/governance'
import type { MeetingKind, MeetingRow } from '../../shared/governance'

const props = defineProps<{ bodies: { id: string, name: string }[], meeting?: MeetingRow }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [id: string] }>()
const blank = () => ({ bodyId: props.bodies[0]?.id ?? '', kind: 'ordinary' as MeetingKind, title: '', startsAt: null as number | null, endsAt: null as number | null, spaceId: null as string | null, place: '', onlineLink: '' })
const form = reactive(blank())
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  const m = props.meeting
  Object.assign(form, m
    ? { bodyId: m.bodyId, kind: m.kind, title: m.title, startsAt: m.startsAt, endsAt: m.endsAt, spaceId: m.spaceId, place: m.place ?? '', onlineLink: m.onlineLink ?? '' }
    : blank())
})
const { spaceItems } = useMeetingOptions(() => form.bodyId, open)
const bodyItems = computed(() => props.bodies.map(b => ({ value: b.id, label: b.name })))
const kindItems = computed(() => MEETING_KINDS.map(k => ({ value: k, label: t(`governance.meeting-kinds.${k}`) })))
const spaceName = computed(() => `${t('governance.meeting-form.space')}: ${spaceItems.value.find(s => s.value === form.spaceId)?.label ?? t('governance.meeting-form.no-space')}`)
const validate = () => needs({ bodyId: form.bodyId, title: form.title.trim(), startsAt: form.startsAt, endsAt: form.endsAt })

async function save() {
  const fields = { kind: form.kind, title: form.title.trim(), startsAt: form.startsAt, endsAt: form.endsAt, spaceId: form.spaceId, place: form.spaceId ? null : form.place.trim(), onlineLink: form.onlineLink.trim() }
  const done = props.meeting
    ? await act(`/api/governance/meetings/${encodeURIComponent(props.meeting.id)}`, { method: 'PATCH', body: fields }, formEl.value)
    : await act<{ id: string }>('/api/governance/meetings', { method: 'POST', body: { bodyId: form.bodyId, ...fields } }, formEl.value)
  if (!done) return
  finish(t('governance.meeting-form.saved', { title: fields.title }))
  emit('saved', 'id' in done ? done.id : props.meeting!.id)
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t(meeting ? 'governance.meeting-form.edit' : 'governance.meeting-form.new')"
    :description="meeting?.state === 'agenda_sent' ? t('governance.meeting-form.sent-note') : undefined"
  >
    <template #body>
      <UForm
        id="governance-meeting-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!meeting"
          name="bodyId"
          :label="t('governance.meeting-form.body')"
          required
        >
          <USelect
            v-model="form.bodyId"
            :items="bodyItems"
          />
        </UFormField>
        <UFormField
          name="kind"
          :label="t('governance.meeting-form.kind')"
        >
          <USelect
            v-model="form.kind"
            :items="kindItems"
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('governance.meeting-form.title')"
          :help="t('governance.meeting-form.title-help')"
          required
        >
          <UInput
            v-model="form.title"
            :maxlength="MEETING_LIMITS.title"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="startsAt"
            :label="t('governance.meeting-form.starts')"
            required
          >
            <FieldDateTime v-model="form.startsAt" />
          </UFormField>
          <UFormField
            name="endsAt"
            :label="t('governance.meeting-form.ends')"
            required
          >
            <FieldDateTime
              v-model="form.endsAt"
              :min="form.startsAt ?? undefined"
            />
          </UFormField>
        </div>
        <UFormField
          name="spaceId"
          :label="t('governance.meeting-form.space')"
          :help="t('governance.meeting-form.space-help')"
        >
          <USelectMenu
            v-model="form.spaceId"
            value-key="value"
            :items="spaceItems"
            :aria-label="spaceName"
            :placeholder="t('governance.meeting-form.no-space')"
            clear
          />
        </UFormField>
        <UFormField
          v-if="!form.spaceId"
          name="place"
          :label="t('governance.meeting-form.place')"
          :help="t('governance.meeting-form.place-help')"
        >
          <UInput
            v-model="form.place"
            :maxlength="MEETING_LIMITS.place"
          />
        </UFormField>
        <UFormField
          name="onlineLink"
          :label="t('governance.meeting-form.link')"
          :help="t('governance.meeting-form.link-help')"
        >
          <UInput
            v-model="form.onlineLink"
            type="url"
            :maxlength="MEETING_LIMITS.link"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-meeting-form"
        :busy="busy"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
