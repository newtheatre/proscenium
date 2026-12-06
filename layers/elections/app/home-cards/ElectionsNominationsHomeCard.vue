<!-- An officials' console home card (EL-34): how many wait on this person, and the elections list that leads to them. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('elections.home.nominations', { count: props.count ?? 0 })"
    to="/console/elections"
    :action="t('elections.home.nominations-action')"
  />
</template>
