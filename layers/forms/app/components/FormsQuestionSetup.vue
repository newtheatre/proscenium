<!-- What a question's type needs set up: a choice's options, a record question's source, a scale's ends. -->
<script setup lang="ts">
import { CHOICE_TYPES } from '../../shared/builder/edit'
import type { Option, Question } from '../../shared/engine'

defineProps<{ question: Question }>()
const { t } = useT()
const { builder, edit, setQ } = useFormsDetails()
const sources = computed(() => builder.sources.value.map(s => ({ value: s.key, label: t(s.label) })))
/** Choosing people as the source makes the answers personal, unless the author has already said they are more than that. */
function setSource(key: string) {
  edit<Question>((q) => {
    q.source = key
    const people = builder.sources.value.find(s => s.key === key)?.people
    if (people && (q.dataClass === 'public' || q.dataClass === 'internal')) q.dataClass = 'personal'
    if (!people) Reflect.deleteProperty(q, 'peopleInvolved')
  })
}
const ofPeople = (q: Question) => builder.sources.value.find(s => s.key === q.source)?.people ?? false
const setOptions = (options: Option[], merge?: string) => edit<Question>((q) => { q.options = options }, merge)
</script>

<template>
  <UFormField
    v-if="CHOICE_TYPES.includes(question.type)"
    :label="t('forms.screens.options.title')"
  >
    <FormsOptionsEditor
      :question="question"
      @change="setOptions"
    />
    <USwitch
      v-if="['choice.single', 'choice.multiple', 'choice.dropdown'].includes(question.type)"
      class="mt-3"
      :model-value="!!question.allowOther"
      :label="t('forms.screens.options.allow-other')"
      @update:model-value="setQ('allowOther', $event || undefined)"
    />
  </UFormField>
  <USwitch
    v-if="['choice.dropdown', 'record'].includes(question.type)"
    :model-value="!!question.multiple"
    :label="t('forms.screens.details.multiple')"
    @update:model-value="setQ('multiple', $event || undefined)"
  />
  <UFormField
    v-if="question.type === 'record'"
    :label="t('forms.screens.details.source')"
    :help="t('forms.screens.details.source-help')"
  >
    <USelect
      :model-value="question.source"
      :items="sources"
      :placeholder="t('forms.screens.details.source-choose')"
      @update:model-value="setSource($event as string)"
    />
  </UFormField>
  <USwitch
    v-if="question.type === 'record' && ofPeople(question)"
    :model-value="!!question.peopleInvolved"
    :label="t('forms.screens.details.people-involved')"
    :description="t('forms.screens.details.people-involved-help')"
    @update:model-value="setQ('peopleInvolved', $event || undefined)"
  />
  <USwitch
    v-if="question.type === 'record' && question.source"
    :model-value="!!question.openSearch"
    :label="t('forms.screens.details.open-search')"
    :description="t('forms.screens.details.open-search-help')"
    @update:model-value="setQ('openSearch', $event || undefined)"
  />
  <div
    v-if="question.type === 'rating' || question.type === 'scale'"
    class="grid grid-cols-2 gap-3"
  >
    <UFormField
      v-if="question.type === 'scale'"
      :label="t('forms.screens.details.scale-min')"
    >
      <FieldNumber
        class="w-full"
        :model-value="question.scale?.min ?? 0"
        @update:model-value="setQ('scale', { ...question.scale!, min: $event ?? 0 }, true)"
      />
    </UFormField>
    <UFormField :label="t(question.type === 'rating' ? 'forms.screens.details.rating-max' : 'forms.screens.details.scale-max')">
      <FieldNumber
        class="w-full"
        :model-value="question.scale?.max ?? 5"
        :min="1"
        @update:model-value="setQ('scale', { ...question.scale, max: $event ?? 1 }, true)"
      />
    </UFormField>
    <template v-if="question.type === 'scale'">
      <UFormField :label="t('forms.screens.details.scale-min-label')">
        <UInput
          :model-value="question.scale?.minLabel ?? ''"
          @update:model-value="setQ('scale', { ...question.scale!, minLabel: formsText($event) || undefined }, true)"
        />
      </UFormField>
      <UFormField :label="t('forms.screens.details.scale-max-label')">
        <UInput
          :model-value="question.scale?.maxLabel ?? ''"
          @update:model-value="setQ('scale', { ...question.scale!, maxLabel: formsText($event) || undefined }, true)"
        />
      </UFormField>
    </template>
  </div>
</template>
