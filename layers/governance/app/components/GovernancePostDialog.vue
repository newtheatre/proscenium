<!-- New post and Edit post (GV-01.2): its name and key, what it does, its own address, its seats, how
     long a term lasts and what holders must meet (GV-17). A year-end post needs the year end set. -->
<script setup lang="ts">
import { TERM_RULES } from '../../shared/governance'
import type { PostRow, TermRule } from '../../shared/governance'

const props = defineProps<{ bodyId: string, post?: PostRow }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [postId: string] }>()
const blank = () => ({ name: '', key: '', description: '', roleAddress: '', seats: 1, termRule: 'year_end' as TermRule, termDays: undefined as number | undefined, electable: false, listed: true, requirements: [] as string[] })
const form = reactive(blank())
const { te } = useT()
const { data: offered, refresh: loadOptions } = await useAPI<{ options: { value: string, label: string }[] }>('/api/governance/requirement-options', { key: 'governance:requirement-options', immediate: false })
// The key follows the name until someone types one.
const keyTouched = ref(false)
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  const p = props.post
  Object.assign(form, p ? { ...p, description: p.description ?? '', roleAddress: p.roleAddress ?? '', termDays: p.termDays ?? undefined, requirements: [...p.requirements] } : blank())
  keyTouched.value = !!p
  void loadOptions()
})
// A fact's label arrives as its translation key; a requirement no longer offered keeps its place.
const requirementItems = computed(() => {
  const items = (offered.value?.options ?? []).map(o => ({ value: o.value, label: te(o.label) ? t(o.label) : o.label }))
  const known = new Set(items.map(i => i.value))
  return [...items, ...form.requirements.filter(r => !known.has(r)).map(value => ({ value, label: t('governance.post-record.requirement-off') }))]
})
const rules = TERM_RULES.map(value => ({ value, label: t(`governance.term-rules.${value}`) }))
watch(() => form.name, (name) => {
  if (!keyTouched.value) form.key = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
})

const validate = () => needs({ name: form.name.trim(), key: form.key, ...(form.termRule === 'days' ? { termDays: form.termDays } : {}) })

async function save() {
  const body = {
    name: form.name.trim(), key: form.key, description: form.description.trim(), roleAddress: form.roleAddress.trim(), seats: form.seats,
    termRule: form.termRule, termDays: form.termRule === 'days' ? form.termDays : null, electable: form.electable, listed: form.listed, requirements: form.requirements,
  }
  const done = props.post
    ? await act(`/api/governance/posts/${encodeURIComponent(props.post.id)}`, { method: 'PATCH', body }, formEl.value)
    : await act<{ id: string }>(`/api/governance/bodies/${encodeURIComponent(props.bodyId)}/posts`, { method: 'POST', body }, formEl.value)
  if (!done) return
  finish(t('governance.post-form.saved', { name: body.name }))
  emit('saved', 'id' in done ? done.id : props.post!.id)
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t(post ? 'governance.post-form.edit' : 'governance.post-form.new')"
  >
    <template #body>
      <UForm
        id="governance-post-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('governance.post-form.name')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="80"
          />
        </UFormField>
        <UFormField
          name="key"
          :label="t('governance.post-form.key')"
          :help="t('governance.post-form.key-help')"
          required
        >
          <UInput
            v-model="form.key"
            maxlength="40"
            @input="keyTouched = true"
          />
        </UFormField>
        <UFormField
          name="description"
          :label="t('governance.post-form.description')"
        >
          <UTextarea
            v-model="form.description"
            :rows="3"
            maxlength="1000"
          />
        </UFormField>
        <UFormField
          name="roleAddress"
          :label="t('governance.post-form.role-address')"
          :help="t('governance.post-form.role-address-help')"
        >
          <UInput
            v-model="form.roleAddress"
            type="email"
            maxlength="254"
          />
        </UFormField>
        <UFormField
          name="seats"
          :label="t('governance.post-form.seats')"
          :help="t('governance.post-form.seats-help')"
        >
          <FieldNumber
            v-model="form.seats"
            :min="1"
            :max="20"
          />
        </UFormField>
        <UFormField
          name="termRule"
          :label="t('governance.post-form.term-rule')"
          :help="t(`governance.term-rules.${form.termRule}-help`)"
        >
          <USelect
            v-model="form.termRule"
            :items="rules"
          />
        </UFormField>
        <UFormField
          v-if="form.termRule === 'days'"
          name="termDays"
          :label="t('governance.post-form.term-days')"
          required
        >
          <FieldNumber
            v-model="form.termDays"
            :min="1"
            :max="3650"
          />
        </UFormField>
        <UFormField
          name="requirements"
          :label="t('governance.post-form.requirements')"
          :help="t('governance.post-form.requirements-help')"
        >
          <USelectMenu
            v-model="form.requirements"
            :items="requirementItems"
            value-key="value"
            multiple
            :placeholder="t('governance.post-form.requirements-none')"
          />
        </UFormField>
        <UCheckbox
          v-model="form.electable"
          :label="t('governance.post-form.electable')"
          :description="t('governance.post-form.electable-help')"
        />
        <UCheckbox
          v-model="form.listed"
          :label="t('governance.post-form.listed')"
          :description="t('governance.post-form.listed-help')"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="governance-post-form"
        :loading="busy"
        :label="t('governance.form.save')"
      />
    </template>
  </USlideover>
</template>
