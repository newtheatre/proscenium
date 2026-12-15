<!-- What the pass's page needs putting right, at the top of the form: each problem names its field
     and links to it, as PageForm's summary does for a long form (docs/kit/interface.md). -->
<script setup lang="ts">
const props = defineProps<{ problems: { id?: string, name: string, message: string }[] }>()
const { t } = useT()

const FIELDS: Record<string, string> = {
  name: 'name', description: 'description', covers: 'covers', productionIds: 'productions', seasonId: 'season',
  coversFrom: 'covers-from', coversUntil: 'covers-until', perShow: 'per-show', uses: 'uses', holder: 'holder',
  channel: 'channel', saleFrom: 'sale-from', saleUntil: 'sale-until', amountMinor: 'price-amount',
}
function labelOf(name: string) {
  const price = /^prices\.(\d+)\.(\w+)$/.exec(name)
  if (!price) return FIELDS[name] ? t(`box-office.passes.field.${FIELDS[name]}`) : null
  const field = price[2] === 'name' ? t('box-office.passes.field.price-name') : FIELDS[price[2]!] ? t(`box-office.passes.field.${FIELDS[price[2]!]}`) : null
  return field && t('box-office.passes.problem.price', { field, number: Number(price[1]) + 1 })
}
const shown = computed(() => props.problems.map(p => ({ ...p, label: labelOf(p.name) })))
function focus(p: { id?: string, name: string }) {
  const el = (p.id && document.getElementById(p.id)) || document.querySelector<HTMLElement>(`[name='${p.name}']`)
  el?.focus()
}
</script>

<template>
  <UAlert
    v-if="problems.length"
    color="error"
    icon="i-lucide-octagon-alert"
    :title="t('core.form.problems', { count: problems.length })"
    role="alert"
  >
    <template #description>
      <ul class="list-disc pl-5">
        <li
          v-for="p in shown"
          :key="p.name"
        >
          <template v-if="p.label">
            <ULink
              :href="`#${p.id ?? p.name}`"
              class="underline"
              @click.prevent="focus(p)"
            >
              {{ p.label }}
            </ULink>:
          </template>
          {{ p.message }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>
