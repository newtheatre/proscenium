<!-- The builder as a layer over the page that needs a form (part 17): the whole screen, so the form is
     built where it is used and closing returns the person to the page as they left it. It loads the
     form itself. Closing saves the last change first, and a change that cannot be saved is not
     dropped without asking. Escape closes nested windows and the details panel first; in a field
     being typed in it does nothing, and anywhere else it closes the layer as Close does.
     The host listens for `changed` (published, opened, closed, settings saved) and `closed`, after
     which it moves focus back to its own control for the form. -->
<script setup lang="ts">
import type { BuilderData } from '../composables/useFormBuilder'

const props = defineProps<{
  formId: string
  /** The form's name while it loads, where the host knows it. */
  title?: string
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [], closed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()

const data = shallowRef<BuilderData | null>(null)
const failed = ref<ReturnType<typeof toRefusal> | null>(null)
const loading = ref(false)
// A reload starts the builder again from what the server has, so it is drawn afresh.
const round = ref(0)
const screen = useTemplateRef<{ leave: () => Promise<boolean> }>('screen')
const name = computed(() => data.value?.form.title ?? props.title ?? t('forms.screens.layer.title'))

async function load() {
  loading.value = true
  failed.value = null
  try {
    data.value = await $api<BuilderData>(`/api/forms/forms/${encodeURIComponent(props.formId)}` as string)
  }
  catch (e) {
    failed.value = toRefusal(e)
  }
  loading.value = false
}
watch(() => open.value && props.formId, (id) => {
  if (!id) return
  data.value = null
  load()
}, { immediate: true })

function changed() {
  emit('changed')
  load()
}
function reload() {
  data.value = null
  round.value++
  load()
}
async function close() {
  if (screen.value && !(await screen.value.leave())) return
  open.value = false
}
// Escape reaches the layer only once nothing nested in it is open. Typing, it is the field's; otherwise it closes, through close().
function escape(event: KeyboardEvent) {
  const at = event.target instanceof Element ? event.target : null
  if (at?.closest('input, textarea, select, [contenteditable="true"]')) event.preventDefault()
}
// A click on something outside it, such as a toast's Undo, never closes it.
const stay = (event: Event) => event.preventDefault()
function returned(event: Event) {
  event.preventDefault()
  emit('closed')
}
const final = computed(() => [403, 404, 410].includes(failed.value?.status ?? 0)) // not-policy: the statuses a retry cannot change
</script>

<template>
  <UModal
    :open="open"
    fullscreen
    :title="name"
    :ui="{ content: 'divide-y-0' }"
    :content="{ onEscapeKeyDown: escape, onInteractOutside: stay, onCloseAutoFocus: returned }"
    @update:open="(now: boolean) => { if (!now) close() }"
  >
    <template #content>
      <FormsBuilderLayerScreen
        v-if="data"
        :key="round"
        ref="screen"
        :data="data"
        @changed="changed"
        @reload="reload"
        @close="close"
      />
      <template v-else>
        <FormsBuilderLayerBar
          :title="name"
          @close="close"
        />
        <div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <EmptyState
            v-if="failed"
            icon="i-lucide-cloud-alert"
            :title="failed.reason"
            :description="failed.remedy"
          >
            <template #actions>
              <UButton
                v-if="!final"
                :label="t('core.failed.retry')"
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="outline"
                :loading="loading"
                @click="load"
              />
              <UButton
                :label="t('forms.screens.layer.close')"
                color="neutral"
                variant="ghost"
                @click="close"
              />
            </template>
          </EmptyState>
          <div
            v-else
            class="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_22rem]"
            role="status"
          >
            <span class="sr-only">{{ t('core.loading') }}</span>
            <USkeleton
              class="hidden h-40 lg:block"
              aria-hidden="true"
            />
            <div
              class="mx-auto w-full max-w-3xl space-y-4"
              aria-hidden="true"
            >
              <USkeleton class="h-24 w-full" />
              <USkeleton class="h-48 w-full" />
            </div>
            <USkeleton
              class="hidden h-64 xl:block"
              aria-hidden="true"
            />
          </div>
        </div>
      </template>
    </template>
  </UModal>
</template>
