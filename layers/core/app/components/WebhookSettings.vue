<!-- A webhook's settings form: its name, address and format, and the events it is sent, chosen by
     module or one at a time. `@save` is awaited, so Save spins until the page has saved. -->
<script setup lang="ts">
import { webhookInput, webhookPatch } from '../../server/webhooks/inputs'
import type { Webhook } from '../../server/webhooks/service'

export interface DeliverableEvent { name: string, module: string, version: number }
export interface WebhookForm { name: string, url: string, format: Webhook['format'], events: string[] }

const props = defineProps<{ isNew: boolean, hook?: Webhook, events: DeliverableEvent[], onSave: (body: Partial<WebhookForm>) => unknown }>()
const form = defineModel<WebhookForm>({ required: true })
const { t, te } = useT()

const formats = computed(() => (['json', 'discord', 'slack'] as const).map(value => ({ value, label: t(`core.webhooks.format.${value}`) })))
const moduleName = (m: string) => te(`${m}.module.name`) ? t(`${m}.module.name`) : m
const groups = computed(() => {
  const by = new Map<string, DeliverableEvent[]>()
  for (const e of props.events) by.set(e.module, [...(by.get(e.module) ?? []), e])
  return [...by].map(([module, events]) => ({ module, name: moduleName(module), events })).sort((a, b) => a.name.localeCompare(b.name))
})
// An event in words ("Night report signed off"); its exact name stays beneath for whoever wires the receiver.
function eventWords(e: DeliverableEvent): string {
  const words = e.name.slice(e.module.length + 1).replace(/[.-]/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
const has = (name: string) => form.value.events.includes(name)
function choose(name: string, on: boolean | 'indeterminate') {
  form.value.events = on === true ? [...new Set([...form.value.events, name])] : form.value.events.filter(e => e !== name)
}
function chooseModule(module: string, on: boolean | 'indeterminate') {
  // Everything from a module stands for each of its events, so they are not listed twice.
  const rest = form.value.events.filter(e => !e.startsWith(`${module}.`))
  form.value.events = on === true ? [...rest, `${module}.*`] : rest
}

// An address left empty on an existing webhook keeps the one it has.
const body = computed(() => {
  const { name, url, format, events } = form.value
  return props.isNew ? { name, url, format, events } : { name, format, events, ...(url.trim() ? { url } : {}) }
})
</script>

<template>
  <UForm
    :schema="isNew ? webhookInput : webhookPatch"
    :state="body"
    class="space-y-6"
    novalidate
    @submit="() => onSave(body)"
  >
    <PageSection :title="t('core.webhooks.about')">
      <UFormField
        name="name"
        :label="t('core.webhooks.name')"
        :help="t('core.webhooks.name-help')"
        required
      >
        <UInput
          v-model="form.name"
          maxlength="60"
        />
      </UFormField>
      <UFormField
        name="url"
        :label="t('core.webhooks.url')"
        :help="hook ? t('core.webhooks.url-keep', { host: hook.host }) : t('core.webhooks.url-help')"
        :required="isNew"
      >
        <UInput
          v-model="form.url"
          type="url"
          inputmode="url"
          autocomplete="off"
          placeholder="https://"
        />
      </UFormField>
      <UFormField
        name="format"
        :label="t('core.webhooks.format')"
        :help="t('core.webhooks.format-help')"
      >
        <USelect
          v-model="form.format"
          :items="formats"
          value-key="value"
          class="w-56"
        />
      </UFormField>
    </PageSection>

    <PageSection
      :title="t('core.webhooks.events')"
      :description="t('core.webhooks.events-help')"
    >
      <UFormField name="events">
        <div class="space-y-5">
          <fieldset
            v-for="group in groups"
            :key="group.module"
            class="space-y-2"
          >
            <legend class="mb-2 font-medium text-highlighted">
              {{ group.name }}
            </legend>
            <!-- Each checkbox names its own id: inside a form field they would all share the field's. -->
            <UCheckbox
              :id="`webhook-event-${group.module}`"
              :model-value="has(`${group.module}.*`)"
              :label="t('core.webhooks.everything-from', { module: group.name })"
              @update:model-value="chooseModule(group.module, $event)"
            />
            <div
              v-if="!has(`${group.module}.*`)"
              class="grid gap-2 ps-6 sm:grid-cols-2"
            >
              <UCheckbox
                v-for="e in group.events"
                :id="`webhook-event-${e.name}`"
                :key="e.name"
                :model-value="has(e.name)"
                :label="eventWords(e)"
                :description="e.name"
                :ui="{ description: 'font-mono text-xs break-all' }"
                @update:model-value="choose(e.name, $event)"
              />
            </div>
          </fieldset>
        </div>
      </UFormField>
    </PageSection>

    <UButton
      type="submit"
      :label="isNew ? t('core.webhooks.new') : t('core.webhooks.save')"
      loading-auto
    />
  </UForm>
</template>
