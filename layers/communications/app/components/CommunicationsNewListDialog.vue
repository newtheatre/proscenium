<!-- A new list (COM-01, S6): its name and key, which side it is for, how people join it and why they
     are on it. An automatic list also names its source. The key follows the name until typed. -->
<script setup lang="ts">
import type { Basis, JoinMode, Side } from '../../shared/codes'

interface NewList { name: string, key: string, description: string, side: Side, joinMode: JoinMode, basis: Basis, sourceKey: string | null, sourceParams: Record<string, string | number> }

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [id: string, name: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { sides, joinModes, bases } = useListChoices()

const blank = (): NewList => ({ name: '', key: '', description: '', side: 'audience', joinMode: 'open', basis: 'consent', sourceKey: null, sourceParams: {} })
const form = ref<NewList>(blank())
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const keyTouched = ref(false)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  form.value = blank()
  keyTouched.value = false
  refusal.value = null
  idempotency = crypto.randomUUID()
})
watch(() => form.value.name, (name) => {
  if (keyTouched.value) return
  form.value.key = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^[^a-z]+/, '').slice(0, 60) // not-policy: the key's bound
  // A key filled in for the person is not one they left empty.
  if (form.value.key) formEl.value?.clear('key')
})
// A basis the side no longer allows falls back to consent.
watch(() => form.value.side, (side) => {
  if (!bases(side).some(b => b.value === form.value.basis)) form.value.basis = 'consent'
  form.value.sourceKey = null
})
const automatic = computed(() => form.value.joinMode === 'automatic')
const basisItems = computed(() => bases(form.value.side))

async function create() {
  refusal.value = null
  const f = form.value
  try {
    const { listId } = await $api<{ listId: string }>('/api/communications/lists', {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: { name: f.name, key: f.key, description: f.description.trim() || null, side: f.side, joinMode: f.joinMode, basis: f.basis, sourceKey: automatic.value ? f.sourceKey : null, sourceParams: automatic.value ? f.sourceParams : null },
    })
    open.value = false
    emit('created', listId, f.name.trim())
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('communications.lists.new')"
  >
    <template #body>
      <UForm
        id="communications-new-list"
        ref="formEl"
        :state="form"
        :validate="() => needs({ name: form.name, key: form.key, ...(automatic ? { sourceKey: form.sourceKey } : {}) })"
        class="space-y-4"
        novalidate
        @submit="create"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('communications.lists.name')"
          :help="t('communications.lists.name-help')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="80"
          />
        </UFormField>
        <UFormField
          name="key"
          :label="t('communications.lists.key')"
          :help="t('communications.lists.key-help')"
          required
        >
          <UInput
            v-model="form.key"
            maxlength="60"
            class="font-mono"
            @update:model-value="keyTouched = true"
          />
        </UFormField>
        <UFormField
          name="description"
          :label="t('communications.lists.description')"
          :help="t('communications.lists.description-help')"
        >
          <UTextarea
            v-model="form.description"
            :rows="2"
            maxlength="300"
          />
        </UFormField>
        <UFormField
          name="side"
          :label="t('communications.lists.side-label')"
          :help="t('communications.lists.side-help')"
        >
          <USelect
            v-model="form.side"
            :items="sides"
          />
        </UFormField>
        <UFormField
          name="joinMode"
          :label="t('communications.lists.join-label')"
          :help="t(`communications.lists.join-help.${form.joinMode}`)"
        >
          <USelect
            v-model="form.joinMode"
            :items="joinModes"
          />
        </UFormField>
        <UFormField
          v-if="basisItems.length > 1"
          name="basis"
          :label="t('communications.lists.basis-label')"
          :help="t(`communications.lists.basis-help.${form.basis}`)"
        >
          <USelect
            v-model="form.basis"
            :items="basisItems"
          />
        </UFormField>
        <CommunicationsSourceFields
          v-if="automatic"
          v-model:source-key="form.sourceKey"
          v-model:params="form.sourceParams"
          :side="form.side"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="communications-new-list"
        :loading="formEl?.loading"
        :label="t('communications.lists.create')"
      />
    </template>
  </UModal>
</template>
