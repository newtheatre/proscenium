<!-- Admin's overview while no sending domain is verified (core.home-card): nothing is emailed, not
     even sign-in links, so staff cannot be brought in by an emailed link yet. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    icon="i-lucide-mail-warning"
    warning
    :text="t('core.email-unverified.title')"
    :description="t('core.email-unverified.description')"
    to="/admin/email"
    :action="t('core.email-unverified.action')"
  />
</template>
