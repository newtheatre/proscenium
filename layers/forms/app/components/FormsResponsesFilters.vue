<!-- The responses screen's filters (FB-401): the days, the stage, an answer to pick out, which question
     columns show (from a tablet up) and clearing them. It appears once there has been something to
     filter. Drawn in the page's toolbar and in the layer's, from the screen it is part of. -->
<script setup lang="ts">
const { t } = useT()
const { view, show, clear, from, to, stage, question, filtered, filterCount, filtering, phone, hasAny, stageItems, questionItems, typed, columnItems, hidden } = useFormsResponsesOf()
</script>

<template>
  <div
    v-if="hasAny"
    class="flex min-w-0 flex-wrap items-center gap-2"
  >
    <FilterPanel
      v-model:open="filtering"
      :count="filterCount"
      @clear="clear"
    >
      <div class="grid grid-cols-2 gap-3">
        <UFormField :label="t('forms.screens.responses.from-date')">
          <FieldDate v-model="from" />
        </UFormField>
        <UFormField :label="t('forms.screens.responses.to-date')">
          <FieldDate v-model="to" />
        </UFormField>
      </div>
      <UFormField
        v-if="stageItems.length"
        :label="t('forms.screens.responses.stage')"
      >
        <USelect
          v-model="stage"
          :items="stageItems"
          :placeholder="t('forms.screens.responses.any-stage')"
        />
      </UFormField>
      <UFormField :label="t('forms.screens.responses.where')">
        <USelect
          v-model="question"
          :items="questionItems"
          :placeholder="t('forms.screens.responses.any-answer')"
        />
      </UFormField>
      <UFormField
        v-if="view.question"
        :label="t('forms.screens.responses.is')"
        :help="t('forms.screens.responses.is-help')"
      >
        <UInput
          v-model="typed"
          @change="show({ value: typed.trim() || undefined })"
        />
      </UFormField>
    </FilterPanel>
    <UDropdownMenu
      v-if="columnItems.length > 1 && !phone"
      :items="columnItems"
      :ui="{ content: 'max-h-96 overflow-y-auto' }"
    >
      <UButton
        :label="hidden.length ? t('forms.screens.responses.columns-n', { shown: columnItems.length - hidden.length, of: columnItems.length }) : t('forms.screens.responses.columns')"
        icon="i-lucide-columns-3"
        color="neutral"
        variant="outline"
      />
    </UDropdownMenu>
    <UButton
      v-if="filtered"
      :label="t('forms.screens.responses.clear')"
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      @click="clear"
    />
  </div>
</template>
