<!-- Standing and voting are for someone signed in: anyone else is asked to sign in here and is
     brought back to the same page. -->
<script setup lang="ts">
defineProps<{ why: string }>()
const { t } = useT()
const route = useRoute()
</script>

<template>
  <PageSection
    :title="t('elections.sign-in.title')"
    :description="why"
  >
    <SignInForm :next="route.fullPath" />
  </PageSection>
</template>
