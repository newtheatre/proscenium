<!-- Suggested merges (ID-49): accounts that may belong to one person, most likely first, with the
     reasons. Staff review each on the merge screen or say it is two people; nothing merges itself. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { t } = useT()
const { data, status, error, refresh, dismiss, reviewLink } = await useMergeSuggestions()
</script>

<template>
  <PageFrame
    :title="t('core.navigation.merge-suggestions.label')"
    :description="t('core.merge-suggestions.intro')"
    :trail="[{ label: t('core.navigation.merges.label'), to: '/console/people/merges' }]"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="data && !data.suggestions.length"
        icon="i-lucide-users"
        :title="t('core.merge-suggestions.empty')"
        :description="t('core.merge-suggestions.empty-description')"
      />
      <div
        v-else-if="data"
        class="space-y-3"
      >
        <p
          v-if="data.total > data.suggestions.length"
          class="text-sm text-muted"
        >
          {{ t('core.merge-suggestions.more', { shown: data.suggestions.length, total: data.total }) }}
        </p>
        <MergeSuggestionList
          :suggestions="data.suggestions"
          :review-link="reviewLink"
          @dismiss="dismiss"
        />
      </div>
    </DataBoundary>
  </PageFrame>
</template>
