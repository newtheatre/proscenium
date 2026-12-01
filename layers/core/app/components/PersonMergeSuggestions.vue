<!-- On a person's page (ID-49): the other accounts that may be this person, shown only when there
     are some, to staff who may merge. -->
<script setup lang="ts">
const props = defineProps<{ accountId: string }>()
const { t } = useT()
const { data, dismiss, reviewLink } = await useMergeSuggestions(() => props.accountId)
</script>

<template>
  <PageSection
    v-if="data?.suggestions.length"
    :title="t('core.merge-suggestions.on-person')"
  >
    <MergeSuggestionList
      :suggestions="data.suggestions"
      :review-link="reviewLink"
      @dismiss="dismiss"
    />
  </PageSection>
</template>
