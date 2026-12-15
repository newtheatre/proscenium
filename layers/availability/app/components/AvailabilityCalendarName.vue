<!-- Name a calendar just connected through Google or Microsoft (S14): the provider gives no name
     of its own, so the person gives one, seen only by them. -->
<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

const props = defineProps<{ label: string }>()
const emit = defineEmits<{ save: [label: string] }>()
const { t } = useT()

const LABEL_MAX = 40 // not-policy: as the table's CHECK
const schema = z.object({ label: z.string().trim().min(1, t('availability.calendars.label-needed')).max(LABEL_MAX) })
type State = z.infer<typeof schema>
const state = reactive<State>({ label: props.label })

function save(event: FormSubmitEvent<State>) {
  emit('save', event.data.label)
}
</script>

<template>
  <UForm
    :schema="schema"
    :state="state"
    novalidate
    class="space-y-5"
    @submit="save"
  >
    <UFormField
      :label="t('availability.calendars.label')"
      :help="t('availability.calendars.label-help')"
      name="label"
      required
    >
      <UInput
        v-model="state.label"
        :maxlength="LABEL_MAX"
      />
    </UFormField>
    <UButton
      type="submit"
      :label="t('availability.calendars.name-save')"
      loading-auto
    />
  </UForm>
</template>
