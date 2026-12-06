<!-- Adding one entry to a verification list by hand (V18), with an end date and the holder's name
     where they are known. -->
<script setup lang="ts">
import { z } from 'zod'

const props = defineProps<{ base: string, valueLabel: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const entry = reactive({ value: '', endsOn: '', name: '' })
const schema = z.object({ value: z.string().trim().min(1).max(254) }) // not-policy: the route's bounds
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  Object.assign(entry, { value: '', endsOn: '', name: '' })
  refusal.value = null
})
async function add() {
  refusal.value = null
  try {
    await $api(`${props.base}/entries` as string, { method: 'POST', body: { value: entry.value, endsOn: entry.endsOn || null, name: entry.name.trim() || null } })
    toast.add({ title: t('membership.screens.list.entry-added'), color: 'success' })
    open.value = false
    emit('added')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipListEntryForm = useFormRef('membershipListEntryForm')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('membership.screens.list.add-entry')"
    :description="t('membership.screens.list.add-help')"
  >
    <template #body>
      <UForm
        id="membership-list-entry"
        ref="membershipListEntryForm"
        :state="entry"
        :schema="schema"
        class="space-y-4"
        novalidate
        @submit="add"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="value"
          :label="valueLabel"
          required
        >
          <UInput
            v-model="entry.value"
            maxlength="254"
            autocomplete="off"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="endsOn"
            :label="t('membership.screens.list.ends-on')"
            :help="t('membership.screens.list.ends-on-help')"
          >
            <FieldDate v-model="entry.endsOn" />
          </UFormField>
          <UFormField
            name="name"
            :label="t('membership.screens.list.holder-name')"
            :help="t('membership.screens.list.holder-name-help')"
          >
            <UInput
              v-model="entry.name"
              maxlength="120"
            />
          </UFormField>
        </div>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-list-entry"
        :loading="membershipListEntryForm?.loading"
        :label="t('membership.screens.list.add-entry')"
      />
    </template>
  </UModal>
</template>
