# Design judgment: Nuxt 4.7 + Nuxt UI 4.13 patterns

Verify exact props with the Nuxt UI MCP (`get-component-metadata`) when unsure.

## Hover preview card: peek without navigating (principle 4)

```vue
<script setup lang="ts">
const props = defineProps<{ projectId: string, name: string }>()
const open = ref(false)
// fetch only when the card opens; key per project so repeat hovers hit the cache
const { data: preview, status } = useLazyFetch(() => `/api/projects/${props.projectId}/preview`, {
  key: `project-preview:${props.projectId}`,
  enabled: open, // 4.5+: blocks the request until the card is first opened
  server: false
})
</script>

<template>
  <UPopover v-model:open="open" mode="hover" enable-touch :open-delay="300">
    <ULink :to="`/projects/${projectId}`" class="font-medium text-highlighted">{{ name }}</ULink>
    <template #content>
      <div class="w-72 p-4">
        <USkeleton v-if="status === 'pending'" class="h-16 w-full" />
        <template v-else-if="preview">
          <p class="text-sm font-medium text-highlighted">{{ preview.name }}</p>
          <p class="mt-1 line-clamp-2 text-xs text-muted">{{ preview.summary }}</p>
          <div class="mt-3 flex items-center justify-between">
            <UAvatarGroup size="2xs" :max="4">
              <UAvatar v-for="m in preview.members" :key="m.id" :src="m.avatar" :alt="m.name" />
            </UAvatarGroup>
            <UBadge :label="preview.status" variant="subtle" size="sm" />
          </div>
        </template>
      </div>
    </template>
  </UPopover>
</template>
```

Keep the link working: hover previews are an accelerator, the click still navigates.

## Clearable search with Esc: system carries the effort (principle 2)

```vue
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core' // add @vueuse/core as a direct dependency
const route = useRoute()
const q = ref(String(route.query.q ?? ''))
const input = useTemplateRef('input')

// keep the query in the URL so back/refresh/share preserve it
watchDebounced(q, value => navigateTo({ query: { ...route.query, q: value || undefined } }, { replace: true }), { debounce: 250 })

function clear() {
  q.value = ''
  input.value?.inputRef?.focus()
}
</script>

<template>
  <UInput
    ref="input"
    v-model="q"
    icon="i-lucide-search"
    placeholder="Search projects"
    :ui="{ trailing: 'pe-1' }"
    @keydown.esc="clear"
  >
    <template v-if="q" #trailing>
      <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear search" @click="clear" />
    </template>
  </UInput>
</template>
```

## Detail in a slideover, list stays put (principle 4)

```vue
<script setup lang="ts">
const route = useRoute()
const selectedId = computed(() => route.query.selected as string | undefined)
const open = computed({
  get: () => !!selectedId.value,
  set: v => { if (!v) navigateTo({ query: { ...route.query, selected: undefined } }) }
})
const { data: item } = useFetch(() => `/api/items/${selectedId.value}`, { enabled: () => !!selectedId.value })
</script>

<template>
  <ItemsTable @select="row => navigateTo({ query: { ...route.query, selected: row.id } })" />
  <USlideover v-model:open="open" :title="item?.name" description="Item details">
    <template #body>
      <ItemDetails v-if="item" :item="item" />
    </template>
  </USlideover>
</template>
```

The selection lives in the URL, so the panel survives refresh and can be shared. `enabled` accepts a ref or getter (4.5+).

## Undo instead of "Are you sure?" for reversible actions (principles 2, 5)

```ts
// in <script setup>: composables must run at setup time, not inside the handler
const toast = useToast()
const { data: projects } = useNuxtData<Project[]>('projects') // the key used by useAsyncData('projects', …)

async function archive(project: Project) {
  const previous = projects.value
  projects.value = previous?.filter(p => p.id !== project.id) // optimistic

  let undone = false
  toast.add({
    title: `Archived “${project.name}”`,
    color: 'neutral',
    icon: 'i-lucide-archive',
    actions: [{ label: 'Undo', onClick: () => { undone = true; projects.value = previous } }],
    'onUpdate:open': async (isOpen: boolean) => {
      if (!isOpen && !undone) {
        await $fetch(`/api/projects/${project.id}/archive`, { method: 'POST' })
      }
    }
  })
}
```

Reserve a `UModal` confirmation for actions that truly can't be undone (permanent deletion, payments).

## Empty state as onboarding (principle 3)

```vue
<template>
  <UEmpty
    v-if="!projects?.length"
    icon="i-lucide-folder-plus"
    title="Create your first project"
    description="Projects group your tasks and teammates. Start blank or from a template."
    :actions="[
      { label: 'New project', icon: 'i-lucide-plus', onClick: openCreate },
      { label: 'Use a template', color: 'neutral', variant: 'outline', to: '/templates' }
    ]"
  />
  <ProjectList v-else :projects="projects" />
</template>
```

Write empty-state copy that says what the area is for and what to do: not "No data".

## Short, skippable guided tour (principle 3)

```vue
<script setup lang="ts">
const done = useCookie<boolean>('onboarding-tour-done', { default: () => false })
const tour = useTour([
  { target: '#new-project', title: 'Start here', description: 'Create a project for each client or initiative.' },
  { target: '#invite', title: 'Bring your team', description: 'Invite teammates when you are ready.' }
])
onMounted(() => { if (!done.value) tour.start() })
function finish() { done.value = true; tour.finish() }
</script>

<template>
  <UPopover :open="tour.open.value" :reference="tour.reference.value" :dismissible="false">
    <template #content>
      <div class="w-64 space-y-2 p-4">
        <p class="text-sm font-medium text-highlighted">{{ tour.current.value?.title }}</p>
        <p class="text-xs text-muted">{{ tour.current.value?.description }}</p>
        <div class="flex justify-between pt-2">
          <UButton color="neutral" variant="ghost" size="sm" label="Skip" @click="finish" />
          <UButton size="sm" :label="tour.hasNext.value ? 'Next' : 'Done'" @click="tour.hasNext.value ? tour.next() : finish()" />
        </div>
      </div>
    </template>
  </UPopover>
</template>
```

`useTour` returns `open`, `index`, `current` (the step object: extra fields like `title`/`description` pass through), `reference`, `total`, `hasNext`, `hasPrev`, `start(i?)`, `next()`, `prev()`, `goTo(i)`, `finish()`. A step with `target: null` is centered in the viewport (good for intro/summary steps).

## One schema for form and API (principle 2)

```ts
// shared/utils/schemas.ts: auto-imported in app and server
import { z } from 'zod'
export const projectSchema = z.object({
  name: z.string().trim().min(1, 'Name your project').max(80),
  visibility: z.enum(['private', 'team']).default('team')
})
export type ProjectInput = z.output<typeof projectSchema>
```

```vue
<!-- app/components/ProjectForm.vue -->
<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
const state = reactive<Partial<ProjectInput>>({ name: '', visibility: 'team' }) // opinionated default
async function onSubmit(e: FormSubmitEvent<ProjectInput>) {
  await $fetch('/api/projects', { method: 'POST', body: e.data })
}
</script>

<template>
  <UForm :schema="projectSchema" :state="state" class="space-y-4" @submit="onSubmit">
    <UFormField name="name" label="Project name">
      <UInput v-model="state.name" autofocus />
    </UFormField>
    <UFormField name="visibility" label="Who can see it">
      <URadioGroup v-model="state.visibility" :items="[{ label: 'My team', value: 'team' }, { label: 'Only me', value: 'private' }]" />
    </UFormField>
    <UButton type="submit" label="Create project" />
  </UForm>
</template>
```

```ts
// server/api/projects.post.ts
import { defineHandler, readValidatedBody } from 'nuxt/server'
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, projectSchema)
  return createProject(input)
})
```

## Opinionated theme in one place (principle 5)

```ts
// app/app.config.ts
export default defineAppConfig({
  ui: {
    colors: { primary: 'indigo', neutral: 'zinc' },
    button: { defaultVariants: { size: 'md' } }
  }
})
```

```css
/* app/assets/css/main.css */
@import "tailwindcss";
@import "@nuxt/ui";

@theme {
  --font-sans: 'Inter', system-ui, sans-serif;
}

:root {
  --ui-radius: 0.375rem;
}
```
