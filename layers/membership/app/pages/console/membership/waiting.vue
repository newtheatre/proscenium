<!-- Waiting (tab 5, "Applications waiting"): the applications that need staff, a view beneath
     Members with no sidebar entry of its own. Members' header counts them and leads here. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { t } = useT()
</script>

<template>
  <PageFrame
    :title="t('membership.screens.applications.view-title')"
    :trail="[{ label: t('membership.navigation.members.label'), to: '/console/membership' }]"
  >
    <MembershipWaiting />
  </PageFrame>
</template>
