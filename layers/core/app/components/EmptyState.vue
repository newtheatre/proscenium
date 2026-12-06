<!-- Empty says what belongs here, why it might be empty, and offers the action that fills it. -->
<script setup lang="ts">
import { Comment, Fragment, Text, type VNode } from 'vue'
import type { ButtonProps } from '@nuxt/ui'

const props = defineProps<{
  title: string
  description?: string
  icon?: string
  /** The screen's documentation page. */
  help?: string
  /** The one thing that fills it, when a button needs no slot of its own. A quieter one takes
      `color="neutral"` and `variant="outline"`; a sign-in or a download takes `external`. */
  action?: { label: string, to?: string, icon?: string, onClick?: () => unknown } & Pick<ButtonProps, 'color' | 'variant' | 'external' | 'target' | 'trailingIcon'>
  /** Something is being made to fill it (an export, a first sync): the icon spins and it is announced. */
  working?: boolean
}>()
const { t } = useT()
const slots = defineSlots<{ actions?: () => VNode[] }>()
// An actions slot that renders nothing (a button behind a v-if) leaves no empty band under the words.
function filled(nodes: VNode[]): boolean {
  return nodes.some(n => n.type === Comment
    ? false
    : n.type === Fragment
      ? Array.isArray(n.children) && filled(n.children as VNode[])
      : n.type !== Text || !!String(n.children).trim())
}
const hasActions = () => !!props.help || !!props.action || (!!slots.actions && filled(slots.actions()))
</script>

<template>
  <UEmpty
    :title="title"
    :description="description"
    :icon="icon ?? 'i-lucide-inbox'"
    :loading="working"
    :role="working ? 'status' : undefined"
    :aria-busy="working || undefined"
  >
    <template
      v-if="hasActions()"
      #actions
    >
      <UButton
        v-if="action"
        loading-auto
        v-bind="action"
      />
      <slot name="actions" />
      <UButton
        v-if="help"
        :to="help"
        color="neutral"
        variant="link"
        :label="t('core.empty.help')"
      />
    </template>
  </UEmpty>
</template>
