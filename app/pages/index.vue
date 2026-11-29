<script setup lang="ts">
import type { ButtonProps, PageFeatureProps } from '@nuxt/ui'

const heroLinks: ButtonProps[] = [
  { label: 'Deploy to Cloudflare', to: site.deploy, target: '_blank', icon: 'i-simple-icons-cloudflare', size: 'xl' },
  { label: 'See how to set it up', to: '#setup', color: 'neutral', variant: 'outline', trailingIcon: 'i-lucide-arrow-down', size: 'xl' },
]

const principles: PageFeatureProps[] = [
  { title: 'Your copy, your data', icon: 'i-lucide-key-round', description: 'It runs in your own Cloudflare account and the database is yours. We take no booking fee and no commission.' },
  { title: 'No servers to look after', icon: 'i-lucide-cloud', description: 'Cloudflare runs it on its own network. There is nothing to patch, and it keeps up when a big show goes on sale.' },
  { title: 'Card details never touch it', icon: 'i-lucide-lock-keyhole', description: 'Payments go through a payment provider or a card reader, so no card number ever reaches Proscenium.' },
  { title: 'Money you can trust', icon: 'i-lucide-book-open-check', description: 'Every penny lands in a balanced ledger that cannot be edited. A correction is a new entry, never a rewrite.' },
  { title: 'No passwords to leak', icon: 'i-lucide-shield-check', description: 'People sign in with a passkey or an emailed code. Staff confirm it is them before anything sensitive.' },
  { title: 'Updates that merge cleanly', icon: 'i-lucide-git-merge', description: 'Your own pages live in one folder that new releases never touch, so updating is an ordinary merge.' },
]

const faqs = [
  {
    label: 'Do I need to know how to code?',
    content: 'No. Everything a theatre changes from day to day, from prices to opening hours to who can do what, is a setting inside the app. Your own pages, such as "About us", are Markdown files you can edit on GitHub\'s website.',
  },
  {
    label: 'What does the AGPL licence mean for us?',
    content: 'You can use Proscenium, change it and share it, for free. If you change the code and run it for other people, you share your changes under the same licence. Your data is yours.',
  },
  {
    label: 'Who makes it?',
    content: 'Proscenium is built at the Nottingham New Theatre, a student theatre in Nottingham, where it runs the website and box office. It is designed for any theatre to use.',
  },
  {
    label: 'How do updates reach my copy?',
    content: 'New versions arrive as an ordinary Git merge into your copy. Upstream never changes your own folder, so your pages and modules never conflict. Cloudflare then builds and publishes the result for you.',
  },
  {
    label: 'Can we try it before going live?',
    content: 'Yes. A new site starts in maintenance mode, so the public sees a holding page while you set things up, and practice mode lets volunteers try the till and the door without touching real money.',
  },
]
</script>

<template>
  <div>
    <UPageHero
      headline="Free and open source"
      title="Run your theatre on software you own"
      description="Proscenium is box office, bar, front of house, membership and your public website in one app. It runs on your own Cloudflare account, and one button sets it up."
      :ui="{ container: 'pb-12 sm:pb-16 lg:pb-20' }"
    >
      <template #footer>
        <div class="flex flex-wrap justify-center gap-3">
          <UButton v-for="link in heroLinks" :key="link.label" v-bind="link" />
        </div>
        <p class="mt-8 text-sm text-muted">
          Built at the
          <ULink :to="site.nnt" target="_blank" class="text-default underline">Nottingham New Theatre</ULink>,
          where it runs the website and box office.
        </p>
      </template>

      <ProductShot
        src="/shots/console.webp"
        alt="The console home page: tonight's ticket sales, seats taken at the next performances, bar takings and members."
        :width="1800"
        :height="1037"
        eager
      />
    </UPageHero>

    <div id="features" class="scroll-mt-16">
      <UPageSection
        headline="Box office"
        title="Sell tickets online, at the desk and at the door"
        description="Concessions, member prices and passes on one booking page. Reserve now and pay at the desk, with unpaid reservations released before curtain up."
        orientation="horizontal"
        :features="[
          { title: 'One basket for tickets, passes and the bar', icon: 'i-lucide-shopping-basket' },
          { title: 'Reservations held to pay for later', icon: 'i-lucide-clock' },
          { title: 'Scan tickets at the door with any phone\'s camera', icon: 'i-lucide-scan-line' },
        ]"
      >
        <div class="relative pb-8">
          <ProductShot
            src="/shots/booking.webp"
            alt="Booking a performance: ticket types with prices, a season pass offer and a Continue button."
            :width="952"
            :height="821"
          />
          <div class="absolute right-4 bottom-0 w-28 sm:right-8 sm:w-40">
            <ProductShot
              src="/shots/door.webp"
              alt="The door scanner on a phone, warning that a ticket has already been scanned."
              :width="390"
              :height="844"
              phone
            />
          </div>
        </div>
      </UPageSection>

      <UPageSection
        headline="On the night"
        title="The till and the bar in your volunteers' hands"
        description="Live mode gives each duty a full-screen view on a phone, tablet or laptop. Tickets and drinks go on one payment, and several tills run at once."
        orientation="horizontal"
        reverse
        :features="[
          { title: 'Bar stock, allergens and age checks', icon: 'i-lucide-wine' },
          { title: 'Practice mode for new volunteers', icon: 'i-lucide-life-buoy' },
          { title: 'Duties that need a current training record', icon: 'i-lucide-graduation-cap' },
        ]"
      >
        <ProductShot
          src="/shots/bar-till.webp"
          alt="The bar till in dark mode: a grid of drinks with prices and age-check marks, and the sale total."
          :width="1600"
          :height="784"
        />
      </UPageSection>

      <UPageSection
        headline="Public site"
        title="A website that keeps itself up to date"
        description="What's on, a page for each production and the archive of past shows come straight from your programme. Set your logo and colours in Admin, and write your own pages in Markdown."
        orientation="horizontal"
      >
        <ProductShot
          src="/shots/whats-on.webp"
          alt="The What's on page: shows grouped by month, each with dates and venue."
          :width="1240"
          :height="840"
        />
      </UPageSection>

      <UPageSection
        headline="Admin"
        title="Switch on only what you need"
        description="Every part of Proscenium is a module with its own settings. Start with the box office and add the rest when you are ready."
        orientation="horizontal"
        reverse
      >
        <ProductShot
          src="/shots/modules.webp"
          alt="Admin's Modules page: a card for each module with a switch and a short description."
          :width="775"
          :height="560"
        />
      </UPageSection>
    </div>

    <UPageSection
      title="Everything in the box"
      description="Every module is free, and they all share one app and one database."
      :ui="{ container: 'lg:pt-16' }"
    >
      <ModuleGrid />
    </UPageSection>

    <USeparator />

    <UPageSection
      title="Built the way a theatre needs"
      :features="principles"
      :ui="{ features: 'sm:grid-cols-2 lg:grid-cols-3' }"
    />

    <USeparator />

    <UPageSection
      id="setup"
      class="scroll-mt-16"
      headline="Set it up yourself"
      title="Your own copy in a few minutes"
      description="You need a GitHub account and a Cloudflare account. There is no command line and nothing to copy and paste."
    >
      <SetupSteps />
    </UPageSection>

    <USeparator />

    <UPageSection
      id="costs"
      class="scroll-mt-16"
      title="What it costs"
      description="Proscenium is free. You pay Cloudflare for running it and your payment provider for taking card payments, and nobody else."
    >
      <CostCards />
    </UPageSection>

    <UPageSection id="hosted" class="scroll-mt-16" :ui="{ container: 'py-8 sm:py-12 lg:py-16' }">
      <UPageCTA
        title="Rather someone else ran it?"
        description="A hosted version is in the works: the same open-source Proscenium, set up and kept up to date for you. It is not available yet, so there is no price to share."
        variant="subtle"
        :links="[{ label: 'Watch the repository for news', to: site.repo, target: '_blank', icon: 'i-simple-icons-github', color: 'neutral', variant: 'outline' }]"
      />
    </UPageSection>

    <UPageSection id="questions" class="scroll-mt-16" title="Questions">
      <UAccordion
        :items="faqs"
        type="multiple"
        class="mx-auto w-full max-w-3xl"
        :ui="{ trigger: 'text-base', body: 'text-base text-muted' }"
      />
    </UPageSection>
  </div>
</template>
