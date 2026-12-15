<!-- The passes in a till sale, one line each with a way to take it out: tonight's entries on passes
     found, new passes being sold, and money owed on a pass being paid. -->
<script setup lang="ts">
import type { Buyer } from './BoxOfficeBuyerPicker.vue'
import type { TillPass, TillPassBuy } from './BoxOfficeTillPasses.vue'

defineProps<{ locked: boolean }>()
const entries = defineModel<TillPass[]>('entries', { required: true })
const buys = defineModel<TillPassBuy[]>('buys', { required: true })
const collect = defineModel<TillPass[]>('collect', { required: true })
const { t } = useT()
const { money } = await useMoney()
const holderOf = (p: TillPass) => p.holder ?? t('box-office.screens.panel.pass.no-holder')
const buyerLabel = (b: Buyer | undefined) => (!b ? t('box-office.screens.panel.pass.no-holder') : 'email' in b ? b.email : b.label)
</script>

<template>
  <ul
    v-if="entries.length || buys.length || collect.length"
    class="space-y-1 text-sm"
    :aria-label="t('box-office.screens.panel.pass.in-sale')"
  >
    <li
      v-for="p in entries"
      :key="`entry-${p.code}`"
      class="flex items-center justify-between gap-2"
    >
      <span>{{ t('box-office.screens.panel.pass.entry-line', { name: p.name, holder: holderOf(p), code: p.code }) }}</span>
      <IconButton
        icon="i-lucide-x"
        size="xs"
        :label="t('box-office.screens.panel.pass.remove', { name: p.name })"
        :disabled="locked"
        @click="entries = entries.filter(x => x.code !== p.code)"
      />
    </li>
    <li
      v-for="(b, i) in buys"
      :key="`buy-${i}`"
      class="flex items-center justify-between gap-2"
    >
      <span>{{ t(b.entry ? 'box-office.screens.panel.pass.buy-line' : 'box-office.screens.panel.pass.buy-line-alone', { name: b.name, price: b.priceName, holder: buyerLabel(b.holder) }) }}</span>
      <IconButton
        icon="i-lucide-x"
        size="xs"
        :label="t('box-office.screens.panel.pass.remove', { name: b.name })"
        :disabled="locked"
        @click="buys = buys.filter((_, n) => n !== i)"
      />
    </li>
    <li
      v-for="p in collect"
      :key="`collect-${p.code}`"
      class="flex items-center justify-between gap-2"
    >
      <span>{{ t('box-office.screens.panel.pass.collect-line', { name: p.name, holder: holderOf(p), amount: money(p.owedMinor) }) }}</span>
      <IconButton
        icon="i-lucide-x"
        size="xs"
        :label="t('box-office.screens.panel.pass.remove', { name: p.name })"
        :disabled="locked"
        @click="collect = collect.filter(x => x.code !== p.code)"
      />
    </li>
  </ul>
</template>
