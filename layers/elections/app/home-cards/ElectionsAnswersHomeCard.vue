<!-- The members' home card (EL-34): nominations the person has been asked to accept or support, and where to answer. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('elections.home.answers', { count: props.count ?? 0 }) }}
    </p>
    <UButton
      to="/account/elections"
      :label="t('elections.home.answers-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
