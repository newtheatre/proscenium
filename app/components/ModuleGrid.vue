<template>
  <ul class="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
    <li v-for="module in modules" :key="module.name" class="flex gap-3">
      <UIcon :name="module.icon" class="mt-0.5 size-5 shrink-0 text-primary" />
      <div>
        <h3 class="font-semibold text-highlighted">
          {{ module.name }}
        </h3>
        <p class="mt-1 text-sm text-muted">
          {{ module.description }}
        </p>
      </div>
    </li>
  </ul>
</template>
