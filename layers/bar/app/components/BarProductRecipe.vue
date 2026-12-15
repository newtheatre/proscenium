<!-- A size's recipe: what selling one uses up, line by line, with another size's recipe to copy in
     (a Double from the Single). Open while `variant` is set. -->
<script setup lang="ts">
import type { ProductPage, Variant } from '../composables/useBarProduct'

const variant = defineModel<Variant | null>('variant', { required: true })
const props = defineProps<{ page: ProductPage, refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { whatItems, whatName, unitOf, whatOf } = useBarRecipeWords(() => ({ ...props.page, groupIds: props.page.product.groupIds }))
type Draft = { what: string, quantity: number | null }
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const recipeOf = ref<{ variant: Variant, lines: Draft[] } | null>(null)
const linesOf = (variantId: string): Draft[] => (props.page.recipes[variantId] ?? []).map(l => ({ what: whatOf(l), quantity: l.quantity as number | null }))
watch(variant, (v) => {
  refusal.value = null
  const lines = v ? linesOf(v.id) : []
  recipeOf.value = v ? { variant: v, lines: lines.length ? lines : [{ what: '', quantity: null }] } : null
}, { immediate: true })
const copyItems = computed(() => props.page.product.variants
  .filter(v => v.id !== recipeOf.value?.variant.id && (props.page.recipes[v.id]?.length ?? 0) > 0)
  .map(v => ({ value: v.id, label: v.name })))
function copyFrom(variantId: string) {
  if (!recipeOf.value) return
  recipeOf.value.lines = linesOf(variantId)
}
async function save() {
  const r = recipeOf.value!
  refusal.value = null
  const lines = r.lines.filter(l => l.what && l.quantity).map(l => l.what.startsWith('i:') ? { stockItemId: l.what.slice(2), quantity: l.quantity! } : { choiceGroupId: l.what.slice(2), quantity: l.quantity! })
  try {
    await $api(`/api/bar/variants/${r.variant.id}/recipe` as string, { method: 'POST', body: { lines } })
    variant.value = null
    toast.add({ title: t('bar.screens.product.recipe-saved'), color: 'success' })
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    :open="!!variant"
    :title="recipeOf ? t('bar.screens.product.recipe-title', { size: recipeOf.variant.name }) : ''"
    :description="t('bar.screens.product.recipe-help')"
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="v => { if (!v) variant = null }"
  >
    <template #body>
      <UForm
        v-if="recipeOf"
        id="bar-recipe"
        :state="recipeOf"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="!whatItems.length"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.product.recipe-no-items') }}
        </p>
        <UFormField
          v-if="copyItems.length"
          :label="t('bar.screens.product.recipe-copy')"
          :help="t('bar.screens.product.recipe-copy-help')"
          name="copyFrom"
        >
          <USelectMenu
            :model-value="undefined"
            :items="copyItems"
            :placeholder="t('bar.screens.product.recipe-copy-pick')"
            class="w-48"
            value-key="value"
            @update:model-value="v => copyFrom(v as string)"
          />
        </UFormField>
        <div
          v-for="(line, i) in recipeOf.lines"
          :key="i"
          class="flex items-end gap-2"
        >
          <UFormField
            :label="t('bar.screens.product.recipe-what')"
            :name="`lines.${i}.what`"
            class="min-w-0 flex-1"
          >
            <USelectMenu
              v-model="line.what"
              :items="whatItems"
              value-key="value"
              :placeholder="t('bar.screens.product.recipe-pick')"
            />
          </UFormField>
          <UFormField
            :label="t('bar.screens.product.recipe-quantity')"
            :name="`lines.${i}.quantity`"
          >
            <UFieldGroup>
              <FieldNumber
                v-model="line.quantity"
                :min="1"
              />
              <UBadge
                color="neutral"
                variant="outline"
                size="lg"
                :label="line.what ? unitOf(line.what) : ''"
              />
            </UFieldGroup>
          </UFormField>
          <IconButton
            icon="i-lucide-x"
            :label="line.what ? t('bar.screens.product.recipe-remove-named', { name: whatName(line.what) }) : t('bar.screens.product.recipe-remove')"
            @click="recipeOf.lines.splice(i, 1)"
          />
        </div>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          :label="t('bar.screens.product.recipe-add')"
          @click="recipeOf.lines.push({ what: '', quantity: null })"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-recipe"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
