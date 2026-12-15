<!-- When a question, group, text block or page is shown: the condition as a sentence, and its editor. -->
<script setup lang="ts">
import type { Condition, Question } from '../../shared/engine'

defineProps<{ condition: Condition | undefined, questions: Question[] }>()
const emit = defineEmits<{ change: [condition: Condition | undefined] }>()
const { t } = useT()
const { condition: sentence } = useFormsDetails()
</script>

<template>
  <UFormField
    :label="t('forms.screens.details.shown-when')"
    :help="condition ? sentence(condition) : t('forms.screens.details.always-shown')"
  >
    <FormsConditionEditor
      :model-value="condition"
      :questions="questions"
      @update:model-value="emit('change', $event)"
    />
  </UFormField>
</template>
