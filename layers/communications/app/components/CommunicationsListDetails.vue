<!-- A list's details on its page (S7): name and description change freely; who it is for and why
     people are on it only until anyone has joined. -->
<script setup lang="ts">
import type { Basis, Side } from '../../shared/codes'
import type { ListPage } from '../../shared/views'

interface Details { name: string, description: string, side: Side, basis: Basis, optIn: 'default' | 'on' | 'off', offerAtSignup: boolean }

const props = defineProps<{ page: ListPage }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const { sides, bases, optIns } = useListChoices()

const of = (p: ListPage): Details => ({
  name: p.list.name, description: p.list.description ?? '', side: p.list.side, basis: p.list.basis,
  optIn: p.list.doubleOptIn === null ? 'default' : p.list.doubleOptIn ? 'on' : 'off', offerAtSignup: p.list.offerAtSignup,
})
const form = ref<Details>(of(props.page))
watch(() => props.page, (p) => { form.value = of(p) })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const canManage = computed(() => props.page.canManage)
const fixed = computed(() => props.page.locked || !canManage.value)
const open = computed(() => props.page.list.joinMode === 'open')

async function save() {
  refusal.value = null
  const f = form.value
  try {
    await $api(`/api/communications/lists/${props.page.list.id}` as string, {
      method: 'PATCH',
      body: {
        name: f.name, description: f.description.trim() || null, offerAtSignup: f.offerAtSignup,
        doubleOptIn: f.optIn === 'default' ? null : f.optIn === 'on',
        ...(props.page.locked ? {} : { side: f.side, basis: f.basis }),
      },
    })
    toast.add({ title: t('communications.lists.saved'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UForm
    ref="formEl"
    :state="form"
    :validate="() => needs({ name: form.name })"
    :disabled="!canManage"
    class="max-w-xl space-y-4"
    novalidate
    @submit="save"
  >
    <RefusalNotice :refusal="refusal" />
    <UFormField
      name="name"
      :label="t('communications.lists.name')"
      required
    >
      <UInput
        v-model="form.name"
        maxlength="80"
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
      :help="page.locked ? t('communications.lists.locked') : t('communications.lists.side-help')"
    >
      <USelect
        v-model="form.side"
        :items="sides"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      v-if="bases(form.side).length > 1"
      name="basis"
      :label="t('communications.lists.basis-label')"
      :help="page.locked ? t('communications.lists.locked') : t(`communications.lists.basis-help.${form.basis}`)"
    >
      <USelect
        v-model="form.basis"
        :items="bases(form.side)"
        :disabled="fixed"
      />
    </UFormField>
    <template v-if="open">
      <UFormField
        name="optIn"
        :label="t('communications.lists.opt-in-label')"
        :help="t('communications.lists.opt-in-help')"
      >
        <USelect
          v-model="form.optIn"
          :items="optIns"
        />
      </UFormField>
      <UCheckbox
        v-model="form.offerAtSignup"
        :label="t('communications.lists.offer-at-signup')"
        :description="t('communications.lists.offer-at-signup-help')"
      />
    </template>
    <UButton
      v-if="canManage"
      type="submit"
      :loading="formEl?.loading"
      :label="t('communications.lists.save')"
    />
  </UForm>
</template>
