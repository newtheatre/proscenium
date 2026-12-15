<!-- A question's details: its wording and type, what the type needs, its logic, correct answer, checks
     and data class. -->
<script setup lang="ts">
import { DATA_CLASSES, QUESTION_TYPES, isMarkable, type AnswerKey, type Condition, type Question, type QuestionType } from '../../shared/engine'

const props = defineProps<{ question: Question }>()
const advanced = defineModel<boolean>('advanced', { default: false })
const { t } = useT()
const { builder, def, found, before, edit, setQ } = useFormsDetails()
const published = computed(() => builder.published.value.get(props.question.id))

const setLabel = (label: string) => edit<Question>(q => formsRelabel(def.value, q, label, !!published.value), 'label')
const setType = (type: QuestionType) => edit<Question>(q => formsRetype(q, type))
const types = computed(() => QUESTION_TYPES.map(type => ({ value: type, label: t(`forms.types.${type}.label`), icon: formsQuestionIcon(type) })))
// A published question's answers may be classed as more sensitive, never less.
const classes = computed(() => DATA_CLASSES.map((c, i) => ({ value: c, label: t(`forms.classes.${c}.label`), disabled: !!published.value && i < DATA_CLASSES.indexOf(published.value.dataClass as typeof c) })))
const requiredMode = computed(() => formsRequiredMode(props.question))
function setRequired(mode: string) {
  if (mode === 'never') setQ('required', undefined)
  else if (mode === 'always') setQ('required', true)
  else setQ('required', { all: [] })
}
// ---- marking (FB-513): only somebody who may mark sees correct answers, and only on a marked form ----
const inGroup = computed(() => found.value?.kind === 'inner' && found.value.parent.kind === 'group')
const markable = computed(() => builder.canMark && !!def.value.marking && isMarkable(props.question) && !inGroup.value && props.question.dataClass !== 'special')
const setAnswer = (answer: AnswerKey | undefined, field?: string) => edit<Question>((q) => {
  if (answer) q.answer = answer
  else Reflect.deleteProperty(q, 'answer')
}, field ? `answer-${field}` : undefined)
</script>

<template>
  <UFormField :label="t('forms.screens.details.label')">
    <UTextarea
      :model-value="question.label"
      :rows="1"
      autoresize
      @update:model-value="setLabel(formsText($event))"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.details.help')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="question.help ?? ''"
      :rows="1"
      autoresize
      @update:model-value="setQ('help', formsText($event) || undefined, true)"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.details.type')"
    :help="published ? t('forms.screens.details.type-fixed') : undefined"
  >
    <USelectMenu
      :model-value="question.type"
      :items="types"
      value-key="value"
      :disabled="!!published"
      @update:model-value="setType($event as QuestionType)"
    />
  </UFormField>

  <FormsQuestionSetup :question="question" />

  <FieldGroup :title="t('forms.screens.details.logic')">
    <UFormField :label="t('forms.screens.details.required')">
      <USelect
        :model-value="requiredMode"
        :items="(['never', 'always', 'when'] as const).map(m => ({ value: m, label: t(`forms.screens.details.required-${m}`) }))"
        @update:model-value="setRequired($event as string)"
      />
      <FormsConditionEditor
        v-if="requiredMode === 'when'"
        class="mt-2"
        :model-value="question.required as Condition"
        :questions="before"
        @update:model-value="setQ('required', $event ?? { all: [] })"
      />
    </UFormField>
    <FormsShownWhenField
      :condition="question.visibleWhen"
      :questions="before"
      @change="setQ('visibleWhen', $event)"
    />
  </FieldGroup>

  <FieldGroup
    v-if="markable"
    :title="t('forms.screens.answer-key.title')"
  >
    <FormsAnswerKeyEditor
      :question="question"
      @update:answer="setAnswer"
    />
  </FieldGroup>

  <FormsQuestionChecks :question="question" />

  <FieldGroup :title="t('forms.screens.details.data')">
    <UFormField
      :label="t('forms.screens.details.class')"
      :help="t(`forms.classes.${question.dataClass}.help`)"
    >
      <USelect
        :model-value="question.dataClass"
        :items="classes"
        @update:model-value="setQ('dataClass', $event as Question['dataClass'])"
      />
    </UFormField>
    <!-- What few authors need sits folded away, so the panel is the wording and the rules. -->
    <UCollapsible v-model:open="advanced">
      <UButton
        color="neutral"
        variant="link"
        :icon="advanced ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        :label="t('forms.screens.details.advanced')"
        class="px-0"
      />
      <template #content>
        <UFormField
          class="pt-3"
          :label="t('forms.screens.details.key')"
          :help="t('forms.screens.details.key-help')"
        >
          <UInput
            :model-value="question.key"
            class="font-mono"
            @update:model-value="setQ('key', formsKeyText($event), true)"
          />
        </UFormField>
      </template>
    </UCollapsible>
  </FieldGroup>
</template>
