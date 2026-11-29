<!-- A screenshot of the application in a plain frame. -->
<script setup lang="ts">
defineProps<{ src: string, alt: string, width: number, height: number, phone?: boolean, eager?: boolean }>()
</script>

<template>
  <figure
    class="overflow-hidden border border-default bg-default shadow-lg shadow-black/5"
    :class="phone ? 'mx-auto max-w-[260px] rounded-[2rem] border-4 border-accented' : 'rounded-xl'"
  >
    <img
      :src="src"
      :alt="alt"
      :width="width"
      :height="height"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      class="block h-auto w-full"
    >
  </figure>
</template>
