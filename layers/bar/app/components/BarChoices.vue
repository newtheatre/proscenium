<!-- Choices (Bar specification, tab 10), a section at the foot of Products: shared groups such as Spirit, Mixer or Milk, set up once and
     attached to any number of products on each product's page. A Mixer group lists every drink ticked
     "Can be used as a mixer" by itself; the others list their own options, each with what it adds to
     the price, whether it needs an age check, and its allergens. Options are put in order by dragging
     their handle, its arrow keys or the menu; a retired one can be brought back with Undo. -->
<script setup lang="ts">
import type { ChoiceGroup, ChoiceOption, ChoicesPage } from '../composables/useBarChoices'

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<ChoicesPage>('/api/bar/choices', { key: 'bar:choices' })
const { describeGroup, describeOption } = useBarChoiceWords(money, () => data.value)
const checksLabel = (o: ChoiceOption) => !!data.value?.canAllergens && !data.value.allergensFromStock.includes(o.optionId!)

// The windows: a group, an option of one, and an option's allergens.
const groupTarget = ref<{ group?: ChoiceGroup } | null>(null)
const optionTarget = ref<{ group: ChoiceGroup, option?: ChoiceOption } | null>(null)
const checking = ref<ChoiceOption | null>(null)

async function setGroupActive(g: ChoiceGroup, active: boolean) {
  try {
    await $api(`/api/bar/choices/${g.id}` as string, { method: 'PATCH', body: { active } })
    await refresh()
    offer(active ? t('bar.screens.choices.restored', { name: g.name }) : t('bar.screens.choices.retired', { name: g.name }), async () => {
      await $api(`/api/bar/choices/${g.id}` as string, { method: 'PATCH', body: { active: !active } })
      await refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <section
    id="choices"
    aria-labelledby="bar-choices-title"
    class="space-y-4 pt-6"
  >
    <div class="flex flex-wrap items-center gap-2">
      <h2
        id="bar-choices-title"
        class="text-lg font-semibold text-highlighted"
      >
        {{ t('bar.screens.choices.title') }}
      </h2>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        :label="t('bar.screens.choices.new')"
        class="ms-auto"
        @click="groupTarget = {}"
      />
    </div>
    <p class="text-sm text-muted">
      {{ t('bar.screens.choices.about') }}
    </p>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <EmptyState
          v-if="!data.groups.length"
          icon="i-lucide-list-checks"
          :title="t('bar.screens.choices.empty-title')"
          :description="t('bar.screens.choices.empty')"
          :action="{ label: t('bar.screens.choices.new'), icon: 'i-lucide-plus', onClick: () => { groupTarget = {} } }"
        />
        <BarChoiceGroup
          v-for="g in data.groups"
          :key="g.id"
          :group="g"
          :description="describeGroup(g)"
          :describe-option="describeOption"
          :checks-label="checksLabel"
          :refresh="refresh"
          @edit="groupTarget = { group: g }"
          @active="active => setGroupActive(g, active)"
          @edit-option="option => { optionTarget = { group: g, option } }"
          @check="option => { checking = option }"
        />
        <span
          id="bar-choices-order-help"
          class="sr-only"
        >{{ t('bar.screens.choices.order-keys') }}</span>
      </div>
    </DataBoundary>

    <template v-if="data">
      <BarChoiceGroupEdit
        v-model:target="groupTarget"
        :mixers="data.mixers"
        :refresh="refresh"
      />
      <BarChoiceOptionEdit
        v-model:target="optionTarget"
        :can-stock="data.canStock"
        :stock-items="data.stockItems"
        :stock-of="data.stockOf"
        :refresh="refresh"
      />
      <BarChoiceOptionAllergens
        v-model:option="checking"
        :allergens="data.allergens"
        :refresh="refresh"
      />
    </template>
  </section>
</template>
