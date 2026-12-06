<!-- New action and Edit action (GV-29.1, X1): what is to be done, its one owner (a post of the body or a
     person), when it is due, and the agenda item it came from. With no body given, it asks for one first. -->
<script setup lang="ts">
import { ACTION_LIMITS } from '../../shared/governance'
import type { ActionRow, MeetingItem } from '../../shared/governance'

const props = defineProps<{ bodyId: string, bodies?: { id: string, name: string }[], meetingId?: string, items?: MeetingItem[], action: ActionRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const blank = () => ({ bodyId: '', words: '', dueOn: '', itemId: undefined as string | undefined, by: 'post' as 'post' | 'person', ownerPostId: undefined as string | undefined, ownerAccountId: undefined as string | undefined })
const form = reactive(blank())
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  const a = props.action
  Object.assign(form, a
    ? { bodyId: '', words: a.words, dueOn: a.dueOn ?? '', itemId: a.itemId ?? undefined, by: a.ownerPostId ? 'post' : 'person', ownerPostId: a.ownerPostId ?? undefined, ownerAccountId: a.ownerAccountId ?? undefined }
    : blank())
})
const asksBody = computed(() => !props.bodyId)
const body = computed(() => props.bodyId || form.bodyId)
const bodyItems = computed(() => (props.bodies ?? []).map(b => ({ value: b.id, label: b.name })))
const bodyName = computed(() => `${t('governance.action-form.body')}: ${bodyItems.value.find(b => b.value === form.bodyId)?.label ?? ''}`)
const { path: optionsPath, postItems } = useMeetingOptions(() => body.value, open)
const itemItems = computed(() => (props.items ?? []).map((i, n) => ({ value: i.id, label: t('governance.agenda.numbered', { n: n + 1, title: i.title }) })))
const postName = computed(() => `${t('governance.action-form.owner-post')}: ${postItems.value.find(p => p.value === form.ownerPostId)?.label ?? ''}`)
const itemName = computed(() => `${t('governance.action-form.item')}: ${itemItems.value.find(i => i.value === form.itemId)?.label ?? t('governance.action-form.no-item')}`)
const byItems = computed(() => [{ value: 'post', label: t('governance.action-form.owned-by-post') }, { value: 'person', label: t('governance.action-form.owned-by-person') }])
const validate = () => needs({ ...(asksBody.value ? { bodyId: form.bodyId } : {}), words: form.words.trim(), ...(form.by === 'post' ? { ownerPostId: form.ownerPostId } : { ownerAccountId: form.ownerAccountId }) })

async function save() {
  const fields = {
    words: form.words.trim(), dueOn: form.dueOn || null,
    ownerPostId: form.by === 'post' ? form.ownerPostId : null, ownerAccountId: form.by === 'person' ? form.ownerAccountId : null,
  }
  const done = props.action
    ? await act(`/api/governance/actions/${encodeURIComponent(props.action.id)}`, { method: 'PATCH', body: fields }, formEl.value)
    : await act('/api/governance/actions', { method: 'POST', body: { bodyId: body.value, meetingId: props.meetingId, itemId: form.itemId, ...fields } }, formEl.value)
  if (!done) return
  finish(t(props.action ? 'governance.action-form.saved' : 'governance.action-form.added'))
  emit('saved')
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t(action ? 'governance.action-form.edit' : 'governance.action-form.new')"
  >
    <template #body>
      <UForm
        id="governance-action-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="asksBody"
          name="bodyId"
          :label="t('governance.action-form.body')"
          required
        >
          <USelectMenu
            v-model="form.bodyId"
            value-key="value"
            :items="bodyItems"
            :aria-label="bodyName"
            @update:model-value="form.ownerPostId = undefined"
          />
        </UFormField>
        <UFormField
          name="words"
          :label="t('governance.action-form.words')"
          :help="t('governance.action-form.words-help')"
          required
        >
          <UTextarea
            v-model="form.words"
            :rows="3"
            :maxlength="ACTION_LIMITS.words"
            autoresize
          />
        </UFormField>
        <UFormField
          name="by"
          :label="t('governance.action-form.owner')"
          :help="t('governance.action-form.owner-help')"
        >
          <URadioGroup
            v-model="form.by"
            :items="byItems"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="form.by === 'post'"
          name="ownerPostId"
          :label="t('governance.action-form.owner-post')"
          required
        >
          <USelectMenu
            v-model="form.ownerPostId"
            value-key="value"
            :items="postItems"
            :aria-label="postName"
          />
        </UFormField>
        <UFormField
          v-else
          name="ownerAccountId"
          :label="t('governance.action-form.owner-person')"
          required
        >
          <PersonPicker
            v-model="form.ownerAccountId"
            :endpoint="optionsPath"
          />
        </UFormField>
        <UFormField
          name="dueOn"
          :label="t('governance.action-form.due')"
        >
          <FieldDate v-model="form.dueOn" />
        </UFormField>
        <UFormField
          v-if="!action && itemItems.length"
          name="itemId"
          :label="t('governance.action-form.item')"
        >
          <USelectMenu
            v-model="form.itemId"
            value-key="value"
            :items="itemItems"
            :aria-label="itemName"
            :placeholder="t('governance.action-form.no-item')"
            clear
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-action-form"
        :busy="busy"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
