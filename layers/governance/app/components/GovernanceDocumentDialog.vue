<!-- New document and Edit details (GV-07): its kind, title and summary, its one owner (a post or a
     person), its review period and readers. Given a record, it files that record's kind there (GV-16). -->
<script setup lang="ts">
import type { DocumentRow } from '../../server/register/documents'

interface Kind { id: string, label: string, attachesTo: string | null }
interface Post { id: string, name: string, bodyName: string }

const props = defineProps<{ kinds: Kind[], document?: DocumentRow, record?: { type: string, id: string, kind: string } }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [id: string] }>()
const blank = () => ({ kind: '', title: '', summary: '', ownedBy: 'post' as 'post' | 'person', ownerPostId: undefined as string | undefined, ownerAccountId: undefined as string | undefined, reviewEveryDays: undefined as number | undefined, visibility: 'staff' as 'staff' | 'members', policyId: undefined as string | undefined })
const form = reactive(blank())
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  const d = props.document
  Object.assign(form, d
    ? { kind: d.kind, title: d.title, summary: d.summary ?? '', ownedBy: d.ownerPostId ? 'post' : 'person', ownerPostId: d.ownerPostId ?? undefined, ownerAccountId: d.ownerAccountId ?? undefined, reviewEveryDays: d.reviewEveryDays ?? undefined, visibility: d.visibility === 'members' ? 'members' : 'staff' }
    : { ...blank(), kind: props.record?.kind ?? '' })
})
const ownersPath = computed(() => props.record ? `/api/governance/documents/owners?recordType=${encodeURIComponent(props.record.type)}&recordId=${encodeURIComponent(props.record.id)}` : '/api/governance/documents/owners')
const { data: owners } = useAPI<{ posts: Post[] }>(() => ownersPath.value, { key: `governance:document-owners:${props.record?.id ?? 'register'}`, immediate: false, watch: [open] })
// The register files standalone kinds; a kind that belongs to a record is added from that record.
const kindItems = computed(() => props.kinds.filter(k => (k.attachesTo ?? null) === (props.record?.type ?? null)).map(k => ({ value: k.id, label: t(k.label) })))
const attached = computed(() => props.record ? { recordType: props.record.type, recordId: props.record.id } : {})
const postItems = computed(() => (owners.value?.posts ?? []).map(p => ({ value: p.id, label: `${p.name} (${p.bodyName})` })))
// GV-21: a policy may follow one of the site's policy pages, whose versions become its versions.
const following = computed(() => !props.document && !props.record && form.kind === 'governance.policy')
const { data: pages } = useAPI<{ policies: { id: string, title: string }[] }>('/api/governance/documents/policies', { key: 'governance:policy-pages', immediate: false, watch: [following] })
const pageItems = computed(() => (pages.value?.policies ?? []).map(p => ({ value: p.id, label: p.title })))
const ownedByItems = computed(() => [{ value: 'post', label: t('governance.document-form.owned-by-post') }, { value: 'person', label: t('governance.document-form.owned-by-person') }])
const visibilityItems = computed(() => [{ value: 'staff', label: t('governance.visibilities.staff') }, { value: 'members', label: t('governance.visibilities.members') }])
const owner = computed(() => form.ownedBy === 'post' ? { ownerPostId: form.ownerPostId } : { ownerAccountId: form.ownerAccountId })
const validate = () => needs({ kind: form.kind, title: form.title.trim(), ...(form.ownedBy === 'post' ? { ownerPostId: form.ownerPostId } : { ownerAccountId: form.ownerAccountId }) })

async function save() {
  const fields = {
    title: form.title.trim(), summary: form.summary.trim(), reviewEveryDays: form.reviewEveryDays ?? null, visibility: form.visibility,
    ownerPostId: owner.value.ownerPostId ?? null, ownerAccountId: owner.value.ownerAccountId ?? null,
  }
  const done = props.document
    ? await act(`/api/governance/documents/${encodeURIComponent(props.document.id)}`, { method: 'PATCH', body: fields }, formEl.value)
    : await act<{ id: string }>('/api/governance/documents', { method: 'POST', body: { kind: form.kind, ...attached.value, ...(following.value && form.policyId ? { policyId: form.policyId } : {}), ...fields } }, formEl.value)
  if (!done) return
  finish(t('governance.document-form.saved', { title: fields.title }))
  emit('saved', 'id' in done ? done.id : props.document!.id)
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t(document ? 'governance.document-form.edit' : 'governance.document-form.new')"
  >
    <template #body>
      <UForm
        id="governance-document-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!document && !record"
          name="kind"
          :label="t('governance.document-form.kind')"
          required
        >
          <USelect
            v-model="form.kind"
            :items="kindItems"
          />
        </UFormField>
        <UFormField
          v-if="following"
          name="policyId"
          :label="t('governance.document-form.policy-page')"
          :help="t('governance.document-form.policy-page-help')"
        >
          <USelectMenu
            v-model="form.policyId"
            value-key="value"
            :items="pageItems"
            :placeholder="t('governance.document-form.policy-page-none')"
            clear
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('governance.document-form.title')"
          required
        >
          <UInput
            v-model="form.title"
          />
        </UFormField>
        <UFormField
          name="summary"
          :label="t('governance.document-form.summary')"
          :help="t('governance.document-form.summary-help')"
        >
          <UTextarea
            v-model="form.summary"
            :rows="3"
          />
        </UFormField>
        <UFormField
          name="ownedBy"
          :label="t('governance.document-form.owner')"
          :help="t('governance.document-form.owner-help')"
        >
          <URadioGroup
            v-model="form.ownedBy"
            :items="ownedByItems"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="form.ownedBy === 'post'"
          name="ownerPostId"
          :label="t('governance.document-form.owner-post')"
          required
        >
          <USelectMenu
            v-model="form.ownerPostId"
            value-key="value"
            :items="postItems"
          />
        </UFormField>
        <UFormField
          v-else
          name="ownerAccountId"
          :label="t('governance.document-form.owner-person')"
          required
        >
          <PersonPicker
            v-model="form.ownerAccountId"
            :endpoint="ownersPath"
          />
        </UFormField>
        <UFormField
          name="reviewEveryDays"
          :label="t('governance.document-form.review')"
          :help="t('governance.document-form.review-help')"
        >
          <FieldNumber
            v-model="form.reviewEveryDays"
            :min="1"
          />
        </UFormField>
        <UFormField
          name="visibility"
          :label="t('governance.document-form.visibility')"
          :help="t('governance.document-form.visibility-help')"
        >
          <USelect
            v-model="form.visibility"
            :items="visibilityItems"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-document-form"
        :busy="busy"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
