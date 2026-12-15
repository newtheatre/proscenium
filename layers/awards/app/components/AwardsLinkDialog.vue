<!-- Link an award recorded by name alone to its holder's account: somebody already known, or an email
     address. When that person already holds the award, it offers to merge the two or open the other. -->
<script setup lang="ts">
const props = defineProps<{ awardId: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()

const link = reactive({ how: 'person' as 'person' | 'address', accountId: undefined as string | undefined, address: '' })
const linkEl = useFormRef('linkEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let linkKey = ''
const linkHow = computed(() => (['person', 'address'] as const).map(v => ({ value: v, label: t(`awards.screens.link.how-${v}`) })))
watch(open, (now) => {
  if (!now) return
  Object.assign(link, { how: 'person', accountId: undefined, address: '' })
  refusal.value = null
  linkKey = crypto.randomUUID()
})
async function save(merge: unknown = false) {
  refusal.value = null
  const merging = merge === true
  // A merge says something different from the link that was refused, so it is its own request.
  if (merging) linkKey = crypto.randomUUID()
  try {
    const who = link.how === 'person' ? { accountId: link.accountId } : { address: link.address.trim() }
    await $api(`/api/awards/awards/${props.awardId}/link` as string, { method: 'POST', headers: { 'idempotency-key': linkKey }, body: merging ? { ...who, merge: true } : who })
    open.value = false
    toast.add({ title: t(merging ? 'awards.screens.link.merged-toast' : 'awards.screens.link.linked-toast'), color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    linkEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('awards.screens.link.title')"
    :description="t('awards.screens.link.help')"
  >
    <template #body>
      <UForm
        id="awards-link"
        ref="linkEl"
        :state="link"
        :validate="() => needs(link.how === 'person' ? { accountId: link.accountId } : { address: link.address })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <div
          v-if="refusal?.detail?.awardId"
          class="flex flex-wrap items-center gap-2"
        >
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-merge"
            :label="t('awards.screens.link.merge')"
            loading-auto
            @click="save(true)"
          />
          <UButton
            color="neutral"
            variant="link"
            icon="i-lucide-award"
            :to="`/console/awards/${refusal.detail.awardId}`"
            :label="t('awards.screens.link.open-existing')"
          />
        </div>
        <UFormField
          name="how"
          :label="t('awards.screens.issue.who')"
        >
          <URadioGroup
            v-model="link.how"
            :items="linkHow"
          />
        </UFormField>
        <UFormField
          v-if="link.how === 'person'"
          name="accountId"
          :label="t('awards.screens.issue.person')"
          required
        >
          <PersonPicker v-model="link.accountId" />
        </UFormField>
        <UFormField
          v-else
          name="address"
          :label="t('awards.screens.issue.address')"
          :help="t('awards.screens.issue.address-help')"
          required
        >
          <UInput
            v-model="link.address"
            type="email"
            maxlength="254"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="awards-link"
        :loading="linkEl?.loading"
        :label="t('awards.screens.link.submit')"
      />
    </template>
  </UModal>
</template>
