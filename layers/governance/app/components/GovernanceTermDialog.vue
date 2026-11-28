<!-- Record a term (GV-02): who holds the post, how they came to it, and from when. The end fills
     from the post's rule when left empty; seats, requirements and "not yourself" are the server's. -->
<script setup lang="ts">
import { CAPACITIES } from '../../shared/governance'
import type { Capacity, PostRow } from '../../shared/governance'

const props = defineProps<{ post: PostRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const form = reactive({ accountId: undefined as string | undefined, capacity: 'elected' as Capacity, startsOn: '', endsOn: '' })
const picked = ref('')
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  Object.assign(form, { accountId: undefined, capacity: 'elected', startsOn: '', endsOn: '' })
  picked.value = ''
})
const capacities = CAPACITIES.map(value => ({ value, label: t(`governance.capacities.${value}`) }))
const endHelp = computed(() => props.post?.termRule === 'open' ? t('governance.term-form.ends-open-help') : t('governance.term-form.ends-help'))

async function save() {
  if (!props.post) return
  const body = { accountId: form.accountId, capacity: form.capacity, startsOn: form.startsOn, ...(form.endsOn ? { endsOn: form.endsOn } : {}) }
  if (!await act(`/api/governance/posts/${encodeURIComponent(props.post.id)}/terms`, { method: 'POST', body }, formEl.value)) return
  finish(t('governance.term-form.recorded', { name: picked.value, post: props.post.name }))
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.term-form.title', { post: post?.name ?? '' })"
  >
    <template #body>
      <UForm
        id="governance-term-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ accountId: form.accountId, startsOn: form.startsOn })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="accountId"
          :label="t('governance.term-form.person')"
          required
        >
          <PersonPicker
            v-if="post"
            v-model="form.accountId"
            :endpoint="`/api/governance/posts/${encodeURIComponent(post.id)}/people`"
            @picked="p => picked = p?.label ?? ''"
          />
        </UFormField>
        <UFormField
          name="capacity"
          :label="t('governance.term-form.capacity')"
          :help="t(`governance.capacities.${form.capacity}-help`)"
        >
          <USelect
            v-model="form.capacity"
            :items="capacities"
          />
        </UFormField>
        <UFormField
          name="startsOn"
          :label="t('governance.term-form.starts')"
          required
        >
          <FieldDate v-model="form.startsOn" />
        </UFormField>
        <UFormField
          name="endsOn"
          :label="t('governance.term-form.ends')"
          :help="endHelp"
        >
          <FieldDate
            v-model="form.endsOn"
            :min="form.startsOn || undefined"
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
          form="governance-term-form"
          :loading="busy"
          :label="t('governance.term-form.record')"
        />
      </div>
    </template>
  </UModal>
</template>
