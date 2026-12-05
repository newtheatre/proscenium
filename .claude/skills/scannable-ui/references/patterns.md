# Scannable UI: Nuxt UI 4.13 patterns

Each pattern names the rule(s) from SKILL.md it applies. Check exact props with the Nuxt UI MCP (`get-component-metadata`) or `.nuxt/ui/<component>.ts` if in doubt.

## 1. Receipt-style summary (rules 1, 7)

Labels on the left edge, values on the right edge, total emphasised by muting the rest.

```vue
<script setup lang="ts">
const lines = [
  { label: 'Pro plan · 3 seats', amount: 87 },
  { label: 'Extra storage', amount: 12 },
  { label: 'Discount', amount: -10 }
]
const total = computed(() => lines.reduce((sum, l) => sum + l.amount, 0))
const fmt = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
</script>

<template>
  <dl class="divide-y divide-default text-sm">
    <div v-for="line in lines" :key="line.label" class="flex items-baseline justify-between py-2">
      <dt class="text-muted">{{ line.label }}</dt>
      <dd class="tabular-nums text-toned">{{ fmt(line.amount) }}</dd>
    </div>
    <div class="flex items-baseline justify-between pt-3">
      <dt class="font-medium text-highlighted">Total</dt>
      <dd class="tabular-nums text-lg font-semibold text-highlighted">{{ fmt(total) }}</dd>
    </div>
  </dl>
</template>
```

## 2. Page header with actions on the right edge (rule 2)

```vue
<template>
  <UDashboardPanel id="invoices">
    <template #header>
      <UDashboardNavbar title="Invoices">
        <template #right>
          <UButton color="neutral" variant="ghost" icon="i-lucide-download" aria-label="Export" />
          <UButton icon="i-lucide-plus" label="New invoice" />
        </template>
      </UDashboardNavbar>
      <UDashboardToolbar>
        <!-- a second edge for filters instead of cramming them into the navbar -->
        <template #left>
          <UToggleGroup v-model="status" :items="statusItems" size="sm" />
        </template>
      </UDashboardToolbar>
    </template>
    <template #body>
      <UContainer>…</UContainer>
    </template>
  </UDashboardPanel>
</template>
```

Marketing/content pages: `UPageHeader` with `title`, `description` and `links` (array of button props) keeps actions on one line with the title.

## 3. List rows that build edges (rules 3, 5, 10)

```vue
<script setup lang="ts">
defineProps<{ tasks: { id: string, title: string, project: string, assignee: { name: string, avatar: string }, due: string, status: 'todo' | 'blocked' | 'done' }[] }>()
const statusColor = { todo: 'neutral', blocked: 'error', done: 'success' } as const
</script>

<template>
  <ul class="divide-y divide-default">
    <li v-for="task in tasks" :key="task.id" class="flex items-center gap-3 py-3">
      <!-- fixed-width leading column keeps every title on the same edge -->
      <UAvatar :src="task.assignee.avatar" :alt="task.assignee.name" size="sm" class="shrink-0" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium text-highlighted">{{ task.title }}</p>
        <p class="truncate text-xs text-muted">{{ task.project }}</p>
      </div>
      <UBadge :color="statusColor[task.status]" variant="subtle" size="sm" :label="task.status" class="capitalize" />
      <time class="w-16 shrink-0 text-right text-xs tabular-nums text-muted">{{ task.due }}</time>
    </li>
  </ul>
</template>
```

For a single person, `UUser` gives the avatar + name + description edge for free:

```vue
<UUser :name="member.name" :description="member.role" :avatar="{ src: member.avatar, alt: member.name }" size="md" />
```

## 4. Group dense content instead of padding it (rule 5)

```vue
<script setup lang="ts">
const groups = computed(() => [
  { label: 'Overdue', items: tasks.value.filter(t => t.bucket === 'overdue') },
  { label: 'Today', items: tasks.value.filter(t => t.bucket === 'today') },
  { label: 'This week', items: tasks.value.filter(t => t.bucket === 'week') }
].filter(g => g.items.length))
</script>

<template>
  <section v-for="group in groups" :key="group.label" class="mt-6 first:mt-0">
    <h3 class="mb-1 text-xs font-medium uppercase tracking-wide text-muted">
      {{ group.label }} <span class="text-dimmed">· {{ group.items.length }}</span>
    </h3>
    <TaskList :tasks="group.items" />
  </section>
</template>
```

`USeparator :label="group.label"` is an alternative when sections need a stronger break.

## 5. Settings: one column, defaults quiet, values visible (rules 4, 6, 8)

Instead of a stack of `UCard`s, one constrained column with section headings and horizontal fields.

```vue
<script setup lang="ts">
const settings = reactive({ theme: 'system', digest: 'weekly', sounds: false })
const defaults = { theme: 'system', digest: 'weekly', sounds: false }
const isDefault = (k: keyof typeof defaults) => settings[k] === defaults[k]
</script>

<template>
  <div class="mx-auto max-w-2xl divide-y divide-default">
    <section class="py-6">
      <h2 class="text-sm font-semibold text-highlighted">Appearance</h2>
      <UFormField label="Theme" orientation="horizontal" class="mt-4">
        <USelect
          v-model="settings.theme"
          :items="['system', 'light', 'dark']"
          :color="isDefault('theme') ? 'neutral' : 'primary'"
          :variant="isDefault('theme') ? 'outline' : 'soft'"
          class="w-40"
        />
      </UFormField>
    </section>

    <section class="py-6">
      <h2 class="text-sm font-semibold text-highlighted">Notifications</h2>
      <UFormField label="Email digest" orientation="horizontal" class="mt-4">
        <UToggleGroup
          v-model="settings.digest"
          :items="[{ label: 'Off', value: 'off' }, { label: 'Daily', value: 'daily' }, { label: 'Weekly', value: 'weekly' }]"
          size="sm"
        />
      </UFormField>
      <UFormField label="Sounds" orientation="horizontal" class="mt-4">
        <USwitch v-model="settings.sounds" />
      </UFormField>
    </section>
  </div>
</template>
```

## 6. Table alignment (rule 1)

```ts
import type { TableColumn } from '@nuxt/ui'
const UBadge = resolveComponent('UBadge')

const columns: TableColumn<Invoice>[] = [
  { accessorKey: 'number', header: 'Invoice', meta: { class: { td: 'font-medium text-highlighted' } } },
  { accessorKey: 'customer', header: 'Customer' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => h(UBadge, {
      color: ({ paid: 'success', overdue: 'error', draft: 'neutral' } as const)[row.original.status],
      variant: 'subtle',
      label: row.original.status
    })
  },
  {
    accessorKey: 'amount',
    header: 'Amount',
    meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } },
    cell: ({ row }) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(row.original.amount)
  }
]
```

## 7. Visible filters instead of a hidden menu (rules 9, 12)

```vue
<script setup lang="ts">
const filter = ref<string[]>([])
const items = [
  { label: 'Bugs', value: 'bug', icon: 'i-lucide-bug' },
  { label: 'Features', value: 'feature', icon: 'i-lucide-sparkles' },
  { label: 'Docs', value: 'docs', icon: 'i-lucide-book-open' }
]
</script>

<template>
  <!-- unpressed items stay neutral/outlined; only pressed ones fill -->
  <UToggleGroup v-model="filter" :items="items" multiple size="sm" color="neutral" variant="outline" />
</template>
```

## 8. Emphasis by demotion (rule 7)

```vue
<!-- ❌ everything shouts -->
<UButton color="primary" label="Save" />
<UButton color="primary" label="Preview" />
<UButton color="error" label="Discard" />

<!-- ✅ one loud action, neighbours demoted -->
<div class="flex items-center justify-end gap-2">
  <UButton color="neutral" variant="ghost" label="Discard" />
  <UButton color="neutral" variant="outline" label="Preview" />
  <UButton label="Save" />
</div>
```
