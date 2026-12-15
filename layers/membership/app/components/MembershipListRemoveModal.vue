<!-- Taking one entry off a verification list by its value (V19). -->
<script setup lang="ts">
import { z } from 'zod'

const props = defineProps<{ base: string, valueLabel: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ removed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const removing = ref('')
const schema = z.object({ removing: z.string().trim().min(1).max(254) }) // not-policy: the route's bounds
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  removing.value = ''
  refusal.value = null
})
async function remove() {
  refusal.value = null
  try {
    await $api(`${props.base}/entries/remove` as string, { method: 'POST', body: { value: removing.value } })
    toast.add({ title: t('membership.screens.list.entry-removed'), color: 'success' })
    open.value = false
    emit('removed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipListRemoveForm = useFormRef('membershipListRemoveForm')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('membership.screens.list.remove-entry')"
    :description="t('membership.screens.list.remove-help')"
  >
    <template #body>
      <UForm
        id="membership-list-remove"
        ref="membershipListRemoveForm"
        :state="{ removing }"
        :schema="schema"
        novalidate
        @submit="remove"
      >
        <UFormField
          name="removing"
          :label="valueLabel"
          :error="refusal?.reason"
          required
        >
          <UInput
            v-model="removing"
            maxlength="254"
            autocomplete="off"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-list-remove"
        color="error"
        :loading="membershipListRemoveForm?.loading"
        :label="t('membership.screens.list.remove-entry')"
      />
    </template>
  </UModal>
</template>
