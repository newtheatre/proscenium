<!-- The builder as a page once its form has loaded (pages/console/forms/[id]): the same toolbar and
     workspace as its layer, with the form's tabs, and what the form is used for beside its name. -->
<script setup lang="ts">
import type { BuilderData } from '../composables/useFormBuilder'

const props = defineProps<{ data: BuilderData }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const screen = useFormsBuilderScreen(() => props.data, () => emit('changed'), { reload: () => window.location.reload() })
const { form, badges, live, actions } = screen
</script>

<template>
  <PageFrame
    :title="form.title"
    width="full"
    :trail="[{ label: t('forms.navigation.forms.label'), to: '/console/forms' }]"
  >
    <template #status>
      <span class="hidden items-center gap-1.5 sm:contents">
        <StatusBadge
          v-for="b in badges"
          :key="b.label"
          :tone="b.tone"
          :label="b.label"
        />
        <FormsPlaceBadges
          :places="data.places"
          linked
        />
      </span>
    </template>
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <template #toolbar>
      <div class="flex min-w-0 flex-1 flex-col gap-1 py-1">
        <FormsTabs
          :form-id="form.id"
          current="build"
          :responses="live && !!data.canRead"
          :history="form.liveVersion !== null"
        />
        <FormsBuilderToolbar />
      </div>
    </template>
    <FormsPlaceBadges
      class="sm:hidden"
      :places="data.places"
      linked
    />
    <FormsBuilderWorkspace />
  </PageFrame>
</template>
