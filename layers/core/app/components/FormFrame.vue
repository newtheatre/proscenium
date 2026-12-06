<!-- A form's frame (UI-13): a page, or a panel over the list, with the refusal or the "Please check"
     summary at the top, the save bar in view at the foot, and leaving with unsaved changes asked once.
     PageForm draws its fields in it; a screen whose form PageForm cannot lay out puts its own UForm in
     the slot, with `:id="formId"` and `@error="onError"` from the slot's props. -->
<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'
import type { RefusalView } from '../utils/refusal'

export interface FormProblem { id?: string, name: string, message: string }

const props = withDefaults(defineProps<{
  title: string
  description?: string
  /** The button names the act: "Create performance", "Refund £12.00". Never "Submit". */
  submitLabel: string
  /** Whether anything differs from what is saved: Cancel and leaving then ask once. */
  dirty: boolean
  /** The save is running: Save spins, and neither button can be pressed again. */
  submitting?: boolean
  /** Save cannot be pressed for something no field can fix (a conflict still to settle). */
  blocked?: boolean
  refusal?: RefusalView | null
  /** A panel over the list (with `open`) rather than a page. */
  panel?: boolean
  open?: boolean
  trail?: { label: string, to: string }[]
  /** Where to go on Cancel. Default: back to where the person came from. */
  returnTo?: string
  /** A field's label by its name, for the summary; by default the label drawn for it on the page. */
  labels?: (name: string) => string
}>(), { description: undefined, submitting: false, blocked: false, refusal: null, panel: false, open: undefined, trail: undefined, returnTo: undefined, labels: undefined })
const emit = defineEmits<{ (e: 'cancel'): void, (e: 'update:open', value: boolean): void }>()
defineSlots<{ default: (props: { formId: string, onError: (event: FormErrorEvent) => void }) => unknown }>()

const { t } = useT()
const router = useRouter()
const { confirm } = useConfirm()
const formId = useId()
const USlideover = resolveComponent('USlideover')
const PageFrame = resolveComponent('PageFrame')
const bodySlot = computed(() => props.panel ? 'body' : 'default')

// One convention (L44): every problem shows beside its field; a page adds a summary at the top that
// links to each, and a panel shows only the fields. A server's field refusal joins the summary too.
const problems = ref<FormProblem[]>([])
watch(() => props.submitting, (now) => {
  if (now) problems.value = []
})
function onError(event: FormErrorEvent) {
  if (!props.panel) problems.value = event.errors.map(e => ({ id: e.id, name: String(e.name), message: e.message }))
  const first = event.errors[0]
  if (first?.id) document.getElementById(first.id)?.focus()
}
const summary = computed<FormProblem[]>(() => problems.value.length || props.panel ? problems.value : fieldErrors(props.refusal))

function fieldOf(item: FormProblem): HTMLElement | null {
  return (item.id && document.getElementById(item.id)) || document.querySelector<HTMLElement>(`[name='${item.name}']`)
}
// In the summary a label is followed by ": message", so a label that ends in its own colon loses it.
function labelFor(item: FormProblem): string {
  const id = import.meta.client ? fieldOf(item)?.id : undefined
  const drawn = props.labels?.(item.name) ?? (id ? document.querySelector(`label[for='${id}']`)?.textContent?.trim() : undefined)
  return (drawn || item.name).replace(/\s*:\s*$/, '')
}

// Leaving with unsaved changes asks once: Cancel asks itself, so the guard does not ask again.
const leaving = ref(false)
useLeaveGuard(() => props.dirty && !leaving.value)
async function cancel() {
  if (props.dirty && !(await confirm({ verb: t('core.form.leave'), thing: t('core.form.leave-thing'), consequence: t('core.form.leave-consequence') }))) return
  problems.value = []
  emit('cancel')
  if (props.panel) return
  leaving.value = true
  await (props.returnTo ? navigateTo(props.returnTo) : router.back())
}
</script>

<template>
  <!-- One body, placed in the panel's body slot or the page's default slot. -->
  <component
    :is="panel ? USlideover : PageFrame"
    v-bind="panel ? { open, title, description } : { title, description, trail, width: 'reading' }"
    @update:open="(v: boolean) => { if (!v) cancel(); else emit('update:open', v) }"
  >
    <template #[bodySlot]>
      <div class="space-y-4">
        <RefusalPanel
          v-if="refusal && !summary.length"
          :refusal="refusal"
        />
        <UAlert
          v-if="summary.length"
          color="error"
          icon="i-lucide-octagon-alert"
          :title="t('core.form.problems', { count: summary.length })"
          role="alert"
        >
          <template #description>
            <ul class="list-disc pl-5">
              <li
                v-for="item in summary"
                :key="item.name"
              >
                <ULink
                  :href="`#${item.id ?? item.name}`"
                  class="underline"
                  @click.prevent="fieldOf(item)?.focus()"
                >
                  {{ labelFor(item) }}
                </ULink>: {{ item.message }}
              </li>
            </ul>
          </template>
        </UAlert>
        <slot
          :form-id="formId"
          :on-error="onError"
        />
      </div>
    </template>
    <!-- The save bar stays in view at the foot. -->
    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        :label="t('core.form.cancel')"
        :disabled="submitting"
        @click="cancel"
      />
      <UButton
        type="submit"
        :form="formId"
        :label="submitLabel"
        :loading="submitting"
        :disabled="submitting || blocked"
      />
    </template>
  </component>
</template>
