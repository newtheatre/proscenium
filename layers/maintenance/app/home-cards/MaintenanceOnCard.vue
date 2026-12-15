<!-- The Admin overview's card while maintenance mode is on, so nobody forgets to switch it off (core.home-card). -->
<script setup lang="ts">
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('maintenance.card.line')"
    :description="t('maintenance.card.description')"
    to="/admin/modules/maintenance"
    :action="t('maintenance.card.action')"
  />
</template>
