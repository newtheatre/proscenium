<!-- Checking one value against a verification list (MEM-57): whether it is on the list, until when,
     and whose it is. Nothing here shows the list itself. -->
<script setup lang="ts">
import { z } from 'zod'

interface Shape { kind: 'digits' | 'letters-and-digits', min: number, max: number }
interface Checked { found: boolean, malformed?: boolean, shape?: Shape | null, current?: boolean, endsOn?: string | null, name?: string | null, claimed?: boolean }

const props = defineProps<{ base: string, keyKind: 'email' | 'reference', valueLabel: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day } = useDates()

const checking = ref('')
const checked = ref<Checked | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const schema = z.object({ checking: z.string().trim().min(1).max(254) }) // not-policy: the route's bounds
async function check() {
  refusal.value = null
  try {
    checked.value = await $api<Checked>(`${props.base}/check` as string, { method: 'POST', body: { value: checking.value } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
watch(checking, () => {
  checked.value = null
  refusal.value = null
})
const title = computed(() => {
  const c = checked.value!
  if (c.malformed) return t('membership.screens.list.malformed')
  if (!c.found) return t('membership.screens.list.not-on')
  return t(c.current ? 'membership.screens.list.on' : 'membership.screens.list.on-ended')
})
const description = computed(() => {
  const c = checked.value
  if (!c) return undefined
  if (c.malformed) return c.shape ? t(`membership.screens.list.malformed-${c.shape.kind}`, { min: c.shape.min, max: c.shape.max }) : undefined
  if (!c.found) return undefined
  return [
    c.name ? t('membership.screens.list.name-is', { name: c.name }) : t('membership.screens.list.no-name'),
    c.endsOn ? t(c.current ? 'membership.screens.list.ends' : 'membership.screens.list.ended', { date: day(c.endsOn) }) : '',
    c.claimed ? t('membership.screens.list.claimed') : '',
  ].filter(Boolean).join(' ')
})
</script>

<template>
  <PageSection
    :title="t('membership.screens.list.check')"
    :description="t(`membership.screens.list.check-help-${keyKind}`)"
  >
    <UForm
      :state="{ checking }"
      :schema="schema"
      novalidate
      @submit="check"
    >
      <UFormField
        name="checking"
        :label="valueLabel"
        :error="refusal?.reason"
      >
        <UFieldGroup class="w-full">
          <UInput
            v-model="checking"
            maxlength="254"
            autocomplete="off"
            class="flex-1"
          />
          <UButton
            type="submit"
            color="neutral"
            variant="outline"
            icon="i-lucide-search"
            loading-auto
            :label="t('membership.screens.list.check-button')"
          />
        </UFieldGroup>
      </UFormField>
    </UForm>
    <UAlert
      v-if="checked"
      :color="checked.found && checked.current ? 'success' : checked.malformed ? 'warning' : 'neutral'"
      variant="subtle"
      :icon="checked.found && checked.current ? 'i-lucide-circle-check' : 'i-lucide-circle-x'"
      :title="title"
      :description="description"
    />
  </PageSection>
</template>
