<script setup lang="ts">
// Simulation only: read the emails the instance kept instead of sending (Access-protected).
const address = ref('')
const { data, refresh } = await useFetch<{ id: string, at: number, subject: string, text: string }[]>('/api/x-sim/mail', { query: { to: address }, immediate: false, watch: false })
</script>

<template>
  <UContainer class="py-8 space-y-4">
    <h1 class="text-xl font-semibold">
      Simulation inbox
    </h1>
    <form class="flex gap-2" @submit.prevent="refresh()">
      <UInput v-model="address" placeholder="someone@wsaf-sim.invalid" />
      <UButton type="submit" label="Show emails" />
    </form>
    <article v-for="m in data ?? []" :key="m.id" class="border rounded p-4">
      <p class="font-medium">
        {{ m.subject }}
      </p>
      <pre class="whitespace-pre-wrap text-sm">{{ m.text }}</pre>
    </article>
  </UContainer>
</template>
