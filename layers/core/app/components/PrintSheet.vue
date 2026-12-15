<!-- A page as it prints: the theatre's logo (or name) and when it was printed at the head, the title in
     the brand's heading font over a rule in the brand's colour, and in the foot of every page the
     theatre and the page numbers. On screen it draws only its content. A labels sheet has no head or
     foot and narrow margins; each label carries the brand itself. A dense chart can ask for narrow
     margins and keep its head and foot. See docs/kit/interface.md, Printing. -->
<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  printedAt: number
  orientation?: 'portrait' | 'landscape'
  variant?: 'document' | 'labels'
  margins?: 'normal' | 'narrow'
}>(), { subtitle: undefined, orientation: 'portrait', variant: 'document', margins: 'normal' })

const { t } = useT()
const { time, dayNamed } = useDates()
const { data: brand } = await useBrand()
const name = computed(() => brand.value?.name ?? t('core.public.default-name'))
const printed = computed(() => props.printedAt ? t('core.print.printed', { day: dayNamed(props.printedAt), time: time(props.printedAt) }) : '')
useHead(() => ({
  style: props.variant === 'document'
    ? [{ key: 'core-print-page', innerHTML: printPageCss({ footer: [name.value, printed.value].filter(Boolean).join(' · '), pages: t('core.print.pages', { page: '{page}', pages: '{pages}' }) }) }]
    : [],
}))
</script>

<template>
  <div
    class="print-sheet"
    :data-orientation="orientation"
    :data-variant="variant"
    :data-margins="margins"
  >
    <header
      v-if="variant === 'document'"
      class="mb-6 hidden break-after-avoid space-y-3 border-b-2 border-primary pb-4 [print-color-adjust:exact] print:block"
    >
      <div class="flex items-start justify-between gap-6">
        <BrandMark
          paper
          size="lg"
          class="max-w-[70mm] text-lg font-semibold"
        />
        <p
          v-if="printed"
          class="shrink-0 pt-1 text-end text-xs text-muted"
        >
          {{ printed }}
        </p>
      </div>
      <div class="space-y-1">
        <h1 class="font-(family-name:--brand-display-font) text-2xl leading-tight font-bold text-highlighted">
          {{ title }}
        </h1>
        <p
          v-if="subtitle"
          class="text-base"
        >
          {{ subtitle }}
        </p>
        <slot name="head" />
      </div>
    </header>
    <slot />
  </div>
</template>
