<!-- A budget's holders (BC-14): the people who approve spending on its lines, within budget. Whoever
     manages budgets adds and removes them here, and names a lapsed holder again in one click (ruling 13). -->
<script setup lang="ts">
interface Holder { accountId: string, name: string, addedAt: number }

const props = defineProps<{ budgetId: string, holders: Holder[], lapsed: (Holder & { heldUntil: string })[], canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { day } = useDates()
const toast = useToast()
const { offer } = useUndo()

const adding = ref(false)
const form = reactive({ accountId: undefined as string | undefined })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(adding, (now) => {
  if (!now) return
  form.accountId = undefined
  refusal.value = null
})
const check = () => needs({ accountId: form.accountId })

async function give(accountId: string) {
  await $api(`/api/budgets/budgets/${props.budgetId}/holders` as string, { method: 'POST', body: { accountId } })
  emit('changed')
}
async function save() {
  refusal.value = null
  try {
    await give(form.accountId!)
    adding.value = false
    toast.add({ title: t('budgets.screens.holders.added'), color: 'success' })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
async function remove(h: Holder) {
  try {
    await $api(`/api/budgets/budgets/${props.budgetId}/holders/${h.accountId}` as string, { method: 'DELETE' })
    offer(t('budgets.screens.holders.removed', { name: h.name }), () => give(h.accountId))
    emit('changed')
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
async function nameAgain(h: Holder) {
  try {
    await give(h.accountId)
    toast.add({ title: t('budgets.screens.holders.named-again', { name: h.name }), color: 'success' })
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
const describe = (h: Holder) => t('budgets.screens.holders.since', { day: day(h.addedAt) })
</script>

<template>
  <PageSection
    :title="t('budgets.screens.holders.title')"
    :description="t('budgets.screens.holders.help')"
  >
    <template
      v-if="canManage"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-user-plus"
        :label="t('budgets.screens.holders.add')"
        @click="adding = true"
      />
    </template>
    <p
      v-if="!holders.length"
      class="text-muted"
    >
      {{ t('budgets.screens.holders.none') }}
    </p>
    <RecordList
      v-else
      :label="t('budgets.screens.holders.title')"
      flush
    >
      <RecordListItem
        v-for="h in holders"
        :key="h.accountId"
        icon="i-lucide-user"
        :name="h.name"
        :description="describe(h)"
      >
        <RowActions
          v-if="canManage"
          :items="[{ label: t('budgets.screens.holders.remove'), icon: 'i-lucide-user-minus', onSelect: () => remove(h) }]"
          :label="t('budgets.screens.holders.actions', { name: h.name })"
        />
      </RecordListItem>
    </RecordList>
    <RecordList
      v-if="lapsed.length"
      :label="t('budgets.screens.holders.lapsed')"
      flush
    >
      <RecordListItem
        v-for="h in lapsed"
        :key="h.accountId"
        icon="i-lucide-user-x"
        :name="h.name"
        :description="t('budgets.screens.holders.held-until', { day: day(h.heldUntil) })"
      >
        <UButton
          v-if="canManage"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-user-check"
          :label="t('budgets.screens.holders.name-again')"
          @click="nameAgain(h)"
        />
      </RecordListItem>
    </RecordList>

    <UModal
      v-model:open="adding"
      :title="t('budgets.screens.holders.add')"
    >
      <template #body>
        <UForm
          id="budgets-holder"
          ref="formEl"
          :state="form"
          :validate="check"
          class="space-y-4"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="accountId"
            :label="t('budgets.screens.holders.person')"
            :help="t('budgets.screens.holders.person-help')"
            required
          >
            <PersonPicker
              v-model="form.accountId"
              :endpoint="`/api/budgets/budgets/${budgetId}/people`"
              :exclude="holders.map(h => h.accountId)"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="budgets-holder"
          :loading="formEl?.loading"
          :label="t('budgets.screens.holders.add')"
        />
      </template>
    </UModal>
  </PageSection>
</template>
