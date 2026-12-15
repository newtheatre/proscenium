<!-- The members' home card (EL-34): nominations the person has been asked to accept or support, and where to answer. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('elections.home.answers', { count: props.count ?? 0 })"
    to="/account/elections"
    :action="t('elections.home.answers-action')"
  />
</template>
