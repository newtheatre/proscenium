<!-- The responses to one form (FB-401, FB-402): a row per response and a column per question the
     form has ever had. The filters and the page live in the address, so a view can be sent to
     somebody else. A response opens beside the table; a restricted answer stays shut until somebody
     who may open it asks to, and each time is recorded. The layer over a host's page draws the same
     filters and table (FormsResponsesLayer). -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })
const { t } = useT()
const route = useRoute()
const formId = computed(() => String(route.params.id))
const screen = useFormsResponsesScreen(() => formId.value)
const { data, filtered, exportUrl } = screen
await screen.ready
</script>

<template>
  <PageFrame
    :title="data?.form.title ?? t('forms.screens.responses.title')"
    :description="data && (data.total || filtered) ? t('forms.screens.responses.count', { count: data.total }) : undefined"
    width="full"
    :trail="[{ label: t('forms.navigation.forms.label'), to: '/console/forms' }]"
  >
    <template
      v-if="data?.canExport"
      #primary
    >
      <UButton
        :label="t('forms.screens.responses.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :to="exportUrl"
        external
        target="_blank"
      />
    </template>
    <template #toolbar>
      <div class="flex min-w-0 flex-1 flex-col gap-1 py-1">
        <FormsTabs
          :form-id="formId"
          current="responses"
          :build="!!data?.form.canEdit"
          :history="!!data?.form.canEdit && !!data?.form.published"
        />
        <FormsResponsesFilters />
      </div>
    </template>
    <FormsResponsesTable />
  </PageFrame>
</template>
