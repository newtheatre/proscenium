<!-- "Mailing lists" as a card in My account (S12): the way to the person's own lists. -->
<script setup lang="ts">
const props = defineProps<{ headingId: string }>()
const { t } = useT()
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('communications.mine.title')"
    :description="t('communications.mine.summary')"
    to="/account/mailing-lists"
    icon="i-lucide-mail"
  />
</template>
