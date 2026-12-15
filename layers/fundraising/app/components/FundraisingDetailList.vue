<!-- Labelled details of a record: label beside value on a laptop; on a phone each label sits small above
     its value, so the pairs do not read as one long list. A value with `to` is a link. -->
<script setup lang="ts">
export interface Detail { label: string, value: string, to?: string, external?: boolean }

defineProps<{ details: Detail[] }>()
</script>

<template>
  <dl class="grid gap-x-6 sm:grid-cols-[14rem_1fr] sm:gap-y-3">
    <template
      v-for="d in details"
      :key="d.label"
    >
      <dt class="mt-3 text-sm text-muted first:mt-0 sm:mt-0 sm:text-base">
        {{ d.label }}
      </dt>
      <dd>
        <ULink
          v-if="d.to"
          :to="d.to"
          :target="d.external ? '_blank' : undefined"
          class="text-primary"
        >
          {{ d.value }}
        </ULink>
        <template v-else>
          {{ d.value }}
        </template>
      </dd>
    </template>
  </dl>
</template>
