<!-- The console home card for sizes on sale whose labels are not all read (core.home-card); left off
     the home while there are none. It lives in app/home-cards, the only folder the home resolves cards
     from. Its button opens Products filtered to those sizes. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('bar.screens.allergen-card.unchecked', { count: count ?? 0 })"
    to="/admin/modules/bar/products?allergens=unchecked"
    :action="t('bar.screens.allergen-card.action')"
  />
</template>
