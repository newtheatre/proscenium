<!-- A handover pack from Your posts, so an incoming holder whose term has not started, and who holds
     nothing in the console, can read and receive it. -->
<script setup lang="ts">
const { t } = useT()
const route = useRoute()
const trail = [{ label: t('core.account.title'), to: '/account' }, { label: t('governance.navigation.mine.label'), to: '/account/posts' }]
</script>

<template>
  <GovernanceHandoverRecord
    :id="String(route.params.id)"
    :trail="trail"
  />
</template>
