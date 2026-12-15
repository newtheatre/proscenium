<!-- A step that needs a reason in words, such as cancelling a meeting or sending its agenda late:
     what happens, the reason, and the button that does it. -->
<script setup lang="ts">
import { MEETING_LIMITS } from '../../shared/governance'

type Refused = ReturnType<ReturnType<typeof useRefusal>['toRefusal']>
const props = defineProps<{ title: string, description: string, label: string, help?: string, submit: string, busy: boolean, danger?: boolean, refusal?: Refused | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [reason: string] }>()
const phone = useScreenQuery('(max-width: 639px)')
const id = useId()
const form = reactive({ reason: '' })
watch(open, (now) => {
  if (now) form.reason = ''
})
const validate = () => needs({ reason: form.reason.trim() })
</script>

<template>
  <USlideover
    v-model:open="open"
    :side="phone ? 'bottom' : 'right'"
    :title="props.title"
    :description="props.description"
  >
    <template #body>
      <UForm
        :id="id"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="emit('done', form.reason.trim())"
      >
        <RefusalNotice :refusal="props.refusal ?? null" />
        <UFormField
          name="reason"
          :label="props.label"
          :help="props.help"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="3"
            :maxlength="MEETING_LIMITS.reason"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        :form="id"
        :busy="busy"
        :label="props.submit"
        :danger="danger"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
