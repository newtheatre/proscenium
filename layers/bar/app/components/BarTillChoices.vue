<!-- The bar till's choice window: sizes at the top, then each group with its usual choice already
     picked. Open while `tile` is set; Add emits the size and what was picked on it. -->
<script setup lang="ts">
import { SHORT } from '../composables/useBarTillChoice'
import type { Choice, Group, Item, Option, Tile } from '../composables/useBarTillCatalogue'

const tile = defineModel<Tile | null>('tile', { required: true })
const props = defineProps<{
  groupsOf: (i: Item) => Group[]
  unitOf: (i: Item, picks: Choice[]) => number
  fits: (o: Option) => boolean
  warns: (o: Option) => { tone: 'error' | 'warning', text: string } | null
  refused: boolean
  ageCheck?: { enabled: boolean, challengeAge: number }
}>()
const emit = defineEmits<{ add: [item: Item, picks: Choice[]] }>()

const { t } = useT()
const { money } = await useMoney()
const { choosing, choiceHelp, resize, isPicked, toggle, shownOptions, missing } = useBarTillChoice(tile, { groupsOf: props.groupsOf, fits: props.fits, refused: () => props.refused })
function addChosen() {
  const c = choosing.value!
  if (missing.value) return
  tile.value = null
  emit('add', c.item, c.picks)
}
</script>

<template>
  <UModal
    :open="!!tile"
    :title="tile?.name"
    :description="choosing ? choiceHelp(choosing.item) : undefined"
    @update:open="v => { if (!v) tile = null }"
  >
    <template #body>
      <div
        v-if="tile && choosing"
        class="grid gap-5"
      >
        <div
          v-if="tile.items.length > 1"
          role="group"
          :aria-label="t('bar.desk.choices.size')"
          class="space-y-2"
        >
          <p class="text-sm font-medium">
            {{ t('bar.desk.choices.size') }} <span class="font-normal text-muted">· {{ t('bar.desk.choices.pick-one') }}</span>
          </p>
          <div class="grid gap-2 sm:grid-cols-2">
            <UButton
              v-for="i in tile.items"
              :key="i.variantId"
              size="xl"
              block
              color="neutral"
              :variant="choosing.item.variantId === i.variantId ? 'solid' : 'outline'"
              :aria-pressed="choosing.item.variantId === i.variantId"
              class="justify-between"
              @click="resize(i)"
            >
              <span>{{ i.variant }}</span>
              <span class="tabular-nums">{{ money(unitOf(i, [])) }}</span>
            </UButton>
          </div>
        </div>
        <div
          v-for="g in groupsOf(choosing.item)"
          :key="g.id"
          role="group"
          :aria-label="g.name"
          class="space-y-2"
        >
          <p class="text-sm font-medium">
            {{ g.name }} <span class="font-normal text-muted">· {{ g.maxPicks > 1 ? t('bar.desk.choices.up-to', { count: g.maxPicks }) : g.required ? t('bar.desk.choices.pick-one') : t('bar.desk.choices.optional') }}</span>
          </p>
          <UInput
            v-if="choosing.open[g.id]"
            v-model="choosing.search[g.id]"
            icon="i-lucide-search"
            size="lg"
            :placeholder="t('bar.desk.choices.search', { count: g.options.length })"
            :aria-label="t('bar.desk.choices.search', { count: g.options.length })"
          />
          <div class="grid gap-2 sm:grid-cols-2">
            <UButton
              v-for="o in shownOptions(g)"
              :key="o.key"
              size="xl"
              block
              color="neutral"
              :variant="isPicked(g, o) ? 'solid' : 'outline'"
              :aria-pressed="isPicked(g, o)"
              :disabled="refused && o.ageRestricted && !isPicked(g, o)"
              class="justify-between"
              @click="toggle(g, o)"
            >
              <span class="flex min-w-0 flex-col items-start gap-1 text-start">
                <span class="flex min-w-0 items-center gap-2">
                  <span class="min-w-0 break-words">{{ o.label }}</span>
                  <UBadge
                    v-if="o.ageRestricted && ageCheck?.enabled"
                    color="warning"
                    :variant="isPicked(g, o) ? 'solid' : 'subtle'"
                    size="sm"
                    :label="String(ageCheck.challengeAge)"
                    :aria-label="t('bar.desk.age-check')"
                  />
                </span>
                <UBadge
                  v-if="warns(o)"
                  :color="warns(o)!.tone"
                  variant="solid"
                  size="sm"
                  :icon="warns(o)!.tone === 'error' ? 'i-lucide-octagon-alert' : 'i-lucide-triangle-alert'"
                  :label="warns(o)!.text"
                  class="whitespace-normal"
                />
              </span>
              <span
                v-if="o.deltaMinor"
                class="shrink-0 text-sm tabular-nums"
              >{{ o.deltaMinor > 0 ? '+' : '−' }}{{ money(Math.abs(o.deltaMinor)) }}</span>
            </UButton>
            <UButton
              v-if="g.options.length > SHORT && !choosing.open[g.id]"
              size="xl"
              block
              color="neutral"
              variant="soft"
              icon="i-lucide-ellipsis"
              :label="t('bar.desk.choices.more', { name: g.name.toLowerCase(), count: g.options.length - shownOptions(g).length })"
              @click="choosing.open[g.id] = true"
            />
          </div>
          <p
            v-if="choosing.open[g.id] && !shownOptions(g).length"
            class="text-sm text-muted"
          >
            {{ t('bar.desk.choices.none-found') }}
          </p>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-3">
        <span class="text-sm text-muted">{{ t('bar.desk.choices.separate') }}</span>
        <UButton
          v-if="choosing"
          size="xl"
          icon="i-lucide-plus"
          :disabled="missing"
          :label="t('bar.desk.choices.add', { amount: money(unitOf(choosing.item, choosing.picks)) })"
          @click="addChosen()"
        />
      </div>
    </template>
  </UModal>
</template>
