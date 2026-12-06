<!-- The console home card for comps requests waiting for a decision this person may make (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('box-office.home-card.comps', { count: count ?? 0 })"
    to="/console/box-office/comps"
    :action="t('box-office.home-card.comps-action')"
  />
</template>
