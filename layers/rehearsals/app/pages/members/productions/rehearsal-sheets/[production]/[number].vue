<!-- The printable call sheet (P6; RH-35): the sheet's days in order for the rehearsal room wall, each
     call with its times, room or place, notes, running order and who is called with their own times.
     Drawn in the plain live layout and printed on a branded A4 sheet (PrintSheet) whatever the screen's mode. -->
<script setup lang="ts">
import type { PrintedCall } from '../../../../../../server/sheet-view'

definePageMeta({ layout: 'live' })

const { t } = useT()
const { time, dayLong, range } = useDates()
const route = useRoute()
const sheet = await useCallSheet(() => String(route.params.production), () => String(route.params.number))
const { data, status, error, refresh, days, planner } = sheet
const own = (p: PrintedCall['people'][number]) => p.fromAt && p.untilAt
  ? t('rehearsals.print.own-between', { from: time(p.fromAt), until: time(p.untilAt) })
  : p.fromAt ? t('rehearsals.print.own-from', { time: time(p.fromAt) }) : p.untilAt ? t('rehearsals.print.own-until', { time: time(p.untilAt) }) : ''
const heading = (c: PrintedCall) => c.title ? `${c.kind}: ${c.title}` : c.kind
useHead({ title: () => t('rehearsals.print.title', { number: data.value?.sheet.number ?? '' }) })
const { printedAt, print, download, downloading, canDownload } = usePrint(() => [t('rehearsals.print.title', { number: data.value?.sheet.number ?? '' }), data.value?.production.title].filter(Boolean).join(' - '))
</script>

<template>
  <div class="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 print:max-w-none print:bg-white print:p-0 print:text-black">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="mb-4 flex flex-wrap justify-end gap-2 print:hidden">
          <UButton
            :to="planner"
            icon="i-lucide-calendar-days"
            color="neutral"
            variant="outline"
            :label="t('rehearsals.print.back')"
          />
          <UButton
            icon="i-lucide-printer"
            :label="t('rehearsals.print.print')"
            @click="print"
          />
          <UButton
            v-if="canDownload"
            icon="i-lucide-file-down"
            color="neutral"
            variant="outline"
            :loading="downloading"
            :label="t('core.print.download')"
            class="print:hidden"
            @click="download"
          />
        </div>
        <PrintSheet
          :title="t('rehearsals.print.title', { number: d.sheet.number })"
          :subtitle="`${d.production.title} · ${range(d.sheet.coversFrom, d.sheet.coversTo)}`"
          :printed-at="printedAt"
        >
          <template #head>
            <p
              v-if="d.sheet.message"
              class="whitespace-pre-line pt-2"
            >
              {{ d.sheet.message }}
            </p>
          </template>
          <header class="mb-6 space-y-1 border-b border-default pb-4 print:hidden">
            <p class="text-sm text-muted print:text-black">
              {{ d.production.title }}
            </p>
            <h1 class="text-2xl font-semibold">
              {{ t('rehearsals.print.title', { number: d.sheet.number }) }}
            </h1>
            <p>{{ range(d.sheet.coversFrom, d.sheet.coversTo) }}</p>
            <p
              v-if="d.sheet.message"
              class="whitespace-pre-line pt-2"
            >
              {{ d.sheet.message }}
            </p>
          </header>
          <p
            v-if="!days.length"
            class="text-muted print:text-black"
          >
            {{ t('rehearsals.print.empty') }}
          </p>
          <section
            v-for="day in days"
            :key="day.day"
            class="mb-6 break-inside-avoid-page"
          >
            <h2 class="mb-2 text-lg font-semibold">
              {{ dayLong(day.day) }}
            </h2>
            <RehearsalsPrintedCall
              v-for="c in day.calls"
              :key="c.id"
              :call="c"
              :heading="heading(c)"
              :own="own"
            />
          </section>
        </PrintSheet>
      </template>
    </DataBoundary>
  </div>
</template>
