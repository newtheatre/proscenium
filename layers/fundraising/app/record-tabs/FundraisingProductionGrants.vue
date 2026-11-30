<!-- The Grants tab on a production (FR-52): the applications for the show. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
const { t } = useT()
</script>

<template>
  <FundraisingGrantTab
    :path="`/api/fundraising/productions/${recordId}/grants`"
    :empty="{ title: t('fundraising.production-grants.none'), description: t('fundraising.production-grants.none-help') }"
  />
</template>
