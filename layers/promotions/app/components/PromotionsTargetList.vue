<!-- The things a promotion applies to, or must also find in the sale (with how many), each a kind
     of item a selling module describes, narrowed by that module's own pickers. -->
<script setup lang="ts">
import { PROMOTION_LIMITS } from '../../shared/promotion-checks'

const targets = defineModel<PromotionFormTarget[]>({ required: true })
const props = defineProps<{ kinds: PromotionKind[], role: 'applies' | 'requires' }>()
const { t } = useT()

const kindItems = computed(() => props.kinds.map(k => ({ value: k.kind, label: t(k.label) })))
const kindOf = (kind: string) => props.kinds.find(k => k.kind === kind)
const options = (x: PromotionFormTarget, f: PromotionField) => fieldOptions(x, f, t('promotions.field.any', { what: t(f.label).toLowerCase() }))
// Applies-to keeps at least one; a promotion may need nothing else in the sale.
const removable = computed(() => props.role === 'requires' || targets.value.length > 1)

function setKind(x: PromotionFormTarget, kind: string) {
  x.kind = kind
  x.scope = {}
}
const add = () => targets.value.push({ kind: props.kinds[0]?.kind ?? '', scope: {}, quantity: 1 })
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(x, i) in targets"
      :key="i"
      class="space-y-2 rounded-md bg-elevated/50 p-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <FieldNumber
          v-if="role === 'requires'"
          :model-value="x.quantity"
          :min="1"
          :max="PROMOTION_LIMITS.quantity"
          class="w-28"
          :aria-label="t('promotions.field.requires-quantity')"
          @update:model-value="x.quantity = $event ?? 1"
        />
        <USelect
          :model-value="x.kind"
          :items="kindItems"
          class="w-56"
          :aria-label="t('promotions.field.kind')"
          @update:model-value="setKind(x, $event as string)"
        />
        <IconButton
          v-if="removable"
          icon="i-lucide-x"
          class="ms-auto"
          :label="t('promotions.field.remove-target')"
          @click="targets.splice(i, 1)"
        />
      </div>
      <UFormField
        v-for="f in shownFields(kindOf(x.kind), x)"
        :key="f.id"
        :label="t(f.label)"
        :name="`${role === 'applies' ? 'targets' : 'requires'}.${i}.${f.id}`"
      >
        <USelectMenu
          :model-value="x.scope[f.id] ?? ANY_IN_SCOPE"
          :items="options(x, f)"
          value-key="value"
          :search-input="options(x, f).length > 10 ? undefined : false"
          class="w-72"
          @update:model-value="pickInScope(kindOf(x.kind), x, f, $event as string)"
        />
      </UFormField>
    </div>
    <UButton
      :label="t(role === 'applies' ? 'promotions.field.add-target' : 'promotions.field.add-requires')"
      icon="i-lucide-plus"
      color="neutral"
      variant="link"
      class="px-0"
      @click="add"
    />
  </div>
</template>
