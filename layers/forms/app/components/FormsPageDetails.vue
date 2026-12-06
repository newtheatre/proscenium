<!-- A page's details: its title and help, when it shows, and the routes that lead past the next page. -->
<script setup lang="ts">
import type { Page, Route } from '../../shared/engine'

const props = defineProps<{ page: Page, index: number }>()
const { t } = useT()
const { def, before, edit } = useFormsDetails()
const laterPages = computed(() => def.value.pages.slice(props.index + 1))
const targets = computed(() => [
  ...laterPages.value.map((p, i) => ({ value: `page:${p.id}`, label: p.title.trim() || t('forms.screens.builder.page-n', { n: props.index + i + 2 }) })),
  ...(def.value.endings ?? []).map(e => ({ value: `ending:${e.id}`, label: t('forms.screens.routes.ending', { title: e.title.trim() || t('forms.screens.builder.untitled-ending') }) })),
])
const routeQuestions = computed(() => [...before.value, ...props.page.items.flatMap(i => i.kind === 'question' ? [i] : i.kind === 'row' ? i.items : [])])
const setRoutes = (routes: Route[]) => edit<Page>((p) => {
  if (routes.length) p.routes = routes
  else Reflect.deleteProperty(p, 'routes')
})
function addRoute() {
  const first = targets.value[0]
  if (first) setRoutes([...(props.page.routes ?? []), { when: { all: [] }, to: formsRouteTarget(first.value) }])
}
const setRoute = (i: number, patch: Partial<Route>) => setRoutes((props.page.routes ?? []).map((r, j) => j === i ? { ...r, ...patch } : r))
</script>

<template>
  <UFormField :label="t('forms.screens.details.page-title')">
    <UInput
      :model-value="page.title"
      @update:model-value="edit<Page>((p) => { p.title = formsText($event) }, 'title')"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.details.page-help')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="page.help ?? ''"
      :rows="2"
      autoresize
      @update:model-value="edit<Page>((p) => { p.help = formsText($event) || undefined }, 'help')"
    />
  </UFormField>
  <FormsShownWhenField
    v-if="index > 0"
    :condition="page.visibleWhen"
    :questions="before"
    @change="edit<Page>((p) => { p.visibleWhen = $event })"
  />
  <FieldGroup :title="t('forms.screens.routes.title')">
    <p class="text-sm text-muted">
      {{ t(laterPages.length ? 'forms.screens.routes.help' : 'forms.screens.routes.help-last') }}
    </p>
    <div
      v-for="(route, i) in page.routes ?? []"
      :key="i"
      class="space-y-2 rounded-md border border-default p-2"
    >
      <div class="flex items-center gap-2">
        <span class="text-sm">{{ t('forms.screens.routes.go-to') }}</span>
        <USelect
          class="min-w-0 flex-1"
          size="sm"
          :model-value="formsTargetOf(route)"
          :items="targets"
          :aria-label="t('forms.screens.routes.go-to')"
          @update:model-value="setRoute(i, { to: formsRouteTarget($event as string) })"
        />
        <IconButton
          icon="i-lucide-x"
          size="sm"
          :label="t('forms.screens.routes.remove')"
          @click="setRoutes((page.routes ?? []).filter((_, j) => j !== i))"
        />
      </div>
      <p class="text-sm text-muted">
        {{ t('forms.screens.routes.when') }}
      </p>
      <FormsConditionEditor
        :model-value="route.when"
        :questions="routeQuestions"
        @update:model-value="setRoute(i, { when: $event ?? { all: [] } })"
      />
    </div>
    <UButton
      v-if="targets.length"
      :label="t('forms.screens.routes.add')"
      icon="i-lucide-plus"
      size="sm"
      color="neutral"
      variant="soft"
      @click="addRoute"
    />
  </FieldGroup>
</template>
