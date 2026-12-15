<!-- The responses to a form as a layer over the page where the form is used (part 17): the whole
     screen, with the same filters and table as the responses page, so they are read without leaving
     that page or changing its address. Given a place, its responses come first, with every place's a
     click away. Escape closes what is open inside it first (a response, the filters), then the layer.
     The host listens for `closed`, after which it moves focus back to its own control for the form. -->
<script setup lang="ts">
const props = defineProps<{
  formId: string
  /** The form's name while it loads. */
  title: string
  /** The place the host's page shows (a placement's id): its responses come first. */
  place?: string
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ closed: [] }>()
const { t } = useT()
// A click on something outside it, such as a toast, never closes it.
const stay = (event: Event) => event.preventDefault()
function returned(event: Event) {
  event.preventDefault()
  emit('closed')
}
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    :title="t('forms.screens.responses-layer.title', { name: props.title })"
    :ui="{ content: 'divide-y-0' }"
    :content="{ onInteractOutside: stay, onCloseAutoFocus: returned }"
  >
    <template #content>
      <FormsResponsesLayerScreen
        :form-id="formId"
        :title="title"
        :place="place"
        @close="open = false"
      />
    </template>
  </UModal>
</template>
