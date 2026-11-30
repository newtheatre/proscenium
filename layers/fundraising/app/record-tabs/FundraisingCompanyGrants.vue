<!-- The Grants tab on a company (FR-49): the applications made to it as funder. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
const { t } = useT()
</script>

<template>
  <FundraisingGrantTab
    :path="`/api/fundraising/companies/${recordId}/grants`"
    :empty="{ title: t('fundraising.company-grants.none'), description: t('fundraising.company-grants.none-help') }"
  />
</template>
