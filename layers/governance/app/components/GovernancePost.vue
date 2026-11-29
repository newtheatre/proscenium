<!-- One post inline in a content page: :post{of="treasurer"} names its holders (only those who agreed,
     otherwise the post's own name), field="name" the post, field="address" its address as a link.
     `of` is the post's key (Vue keeps `key` for itself). An unknown or unlisted key shows nothing. -->
<script setup lang="ts">
const props = withDefaults(defineProps<{ of?: string, field?: 'holder' | 'name' | 'address' }>(), { of: '', field: 'holder' })
const { data } = await usePublicCommittee()
const post = computed(() => data.value?.bodies.flatMap(b => b.posts).find(p => p.key === props.of))
const holders = computed(() => (post.value?.holders ?? []).map(h => h.name).filter((n): n is string => !!n))
</script>

<template>
  <span v-if="post">
    <ULink
      v-if="field === 'address' && post.roleAddress"
      :to="`mailto:${post.roleAddress}`"
      class="underline"
    >{{ post.roleAddress }}</ULink>
    <template v-else-if="field === 'holder' && holders.length">{{ holders.join(', ') }}</template>
    <template v-else-if="field !== 'address'">{{ post.name }}</template>
  </span>
</template>
