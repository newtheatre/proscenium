<!-- The details of whatever is selected, beside the canvas: one part for each kind of thing that can be
     selected, or tips when nothing is. -->
<script setup lang="ts">
const { t } = useT()
const { builder, def, found } = useFormsDetails()
const ending = computed(() => def.value.endings?.find(e => e.id === builder.selected.value))
const calculation = computed(() => def.value.calculations?.find(c => c.id === builder.selected.value))
const question = computed(() => found.value && found.value.kind !== 'page' && found.value.item.kind === 'question' ? found.value.item : null)
const group = computed(() => found.value?.kind === 'item' && found.value.item.kind === 'group' ? found.value.item : null)
const content = computed(() => found.value?.kind === 'item' && found.value.item.kind === 'content' ? found.value.item : null)
const page = computed(() => found.value?.kind === 'page' ? { page: found.value.page, index: found.value.pageIndex } : null)
const respondent = computed(() => found.value?.kind === 'item' && found.value.item.kind === 'respondent' ? found.value.item : null)
const end = computed(() => builder.selected.value === FORMS_START ? 'start' : builder.selected.value === FORMS_END ? 'end' : null)
// Kept here, so the advanced part stays open or closed from one question to the next.
const advanced = ref(false)
const TIPS = [{ key: 'tip-drag', icon: 'i-lucide-grip-vertical' }, { key: 'tip-save', icon: 'i-lucide-cloud-check' }]
</script>

<template>
  <div
    class="space-y-5"
    data-forms-details
  >
    <div
      v-if="!found && !ending && !calculation && !end"
      class="space-y-3 text-sm text-muted"
    >
      <p>{{ t('forms.screens.details.nothing') }}</p>
      <p
        v-for="tip in TIPS"
        :key="tip.key"
        class="flex items-start gap-2"
      >
        <UIcon
          :name="tip.icon"
          class="mt-0.5 shrink-0"
        />
        <span class="text-pretty">{{ t(`forms.screens.details.${tip.key}`) }}</span>
      </p>
    </div>

    <FormsQuestionDetails
      v-if="question"
      v-model:advanced="advanced"
      :question="question"
    />
    <FormsGroupDetails
      v-else-if="group"
      :group="group"
    />
    <FormsContentDetails
      v-else-if="content"
      :content="content"
    />
    <FormsRespondentDetails
      v-else-if="respondent"
      :respondent="respondent"
    />
    <FormsPageDetails
      v-else-if="page"
      :page="page.page"
      :index="page.index"
    />
    <FormsCalculationEditor
      v-else-if="calculation"
      :key="calculation.id"
      :calculation="calculation"
    />
    <FormsEndDetails
      v-else-if="end"
      :end="end"
    />
    <FormsEndingDetails
      v-else-if="ending"
      :ending="ending"
    />
  </div>
</template>
