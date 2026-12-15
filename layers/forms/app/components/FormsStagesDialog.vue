<!-- The form's stages (FB-403), for a form that wants them: where a response goes after it is
     sent, and the moves between stages with who may make each, one tab each. A form with none receives
     a response and that is the end of it, so most forms never open this. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ reviewers?: { roles: { id: string, name: string }[], people: Record<string, string> } }>()
const { t } = useT()
const { flow, start, clear, addStage, problemBadge } = useFormsWorkflow()
// Names of people added in this sitting, beside those the form came with; kept across the tabs.
const named = ref<Record<string, string>>({})
const people = computed(() => ({ ...props.reviewers?.people, ...named.value }))
const tab = defineModel<'stages' | 'moves'>('tab', { default: 'stages' })
const tabs = computed(() => [
  { value: 'stages', slot: 'stages' as const, label: t('forms.screens.stages.stages'), badge: problemBadge('stage') },
  { value: 'moves', slot: 'moves' as const, label: t('forms.screens.stages.moves'), badge: problemBadge('move') },
])
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('forms.screens.stages.title')"
    :description="t('forms.screens.stages.help')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div
        v-if="!flow"
        class="space-y-4"
      >
        <p>{{ t('forms.screens.stages.none') }}</p>
        <div class="flex flex-wrap gap-2">
          <UButton
            :label="t('forms.screens.stages.start-review')"
            icon="i-lucide-list-checks"
            @click="start"
          />
          <UButton
            :label="t('forms.screens.stages.start-blank')"
            color="neutral"
            variant="outline"
            @click="addStage"
          />
        </div>
      </div>
      <UTabs
        v-else
        v-model="tab"
        :items="tabs"
        variant="link"
        :ui="{ content: 'pt-4' }"
      >
        <template #stages>
          <FormsStagesList
            :roles="reviewers?.roles ?? []"
            :people="people"
            @named="(id, name) => { named[id] = name }"
          />
        </template>
        <template #moves>
          <FormsMovesList />
        </template>
      </UTabs>
    </template>
    <template
      v-if="flow"
      #footer
    >
      <UButton
        :label="t('forms.screens.stages.clear')"
        color="neutral"
        variant="ghost"
        icon="i-lucide-trash-2"
        @click="clear"
      />
      <UButton
        :label="t('forms.screens.publish.close')"
        color="neutral"
        variant="outline"
        class="ms-auto"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
