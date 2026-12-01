<!-- M12's own questions (E5): the declaration step's pinned form below the statement, whose last
     button sends the declaration with its answers once the fields above are given. -->
<script setup lang="ts">
import type { DeclarationAnswers, DeclarationQuestions } from '../composables/useEvidenceForm'

defineProps<{
  questions: DeclarationQuestions | null
  failed: boolean
  send: (answers: DeclarationAnswers) => Promise<boolean>
  check: () => boolean
}>()
const answers = defineModel<DeclarationAnswers>({ required: true })
const { t } = useT()
</script>

<template>
  <UAlert
    v-if="failed"
    class="mt-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    :title="t('training.evidence.questions-unavailable')"
  />
  <div
    v-else-if="questions"
    class="mt-6 space-y-2"
  >
    <h3 class="font-medium">
      {{ t('training.evidence.questions') }}
    </h3>
    <FormsFill
      v-model="answers"
      :definition="questions.definition"
      :context="{ today: questions.today }"
      :send-label="t('training.evidence.send-declaration')"
      :send="send"
      :check="check"
    />
  </div>
</template>
