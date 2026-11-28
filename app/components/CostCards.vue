<template>
  <UPageGrid>
    <UPageCard title="Proscenium" icon="i-lucide-heart" variant="subtle">
      <template #description>
        <p class="text-2xl font-semibold text-highlighted">
          Free
        </p>
        <p class="mt-2">
          Open source under the AGPL. No licence fee, no booking fee, no commission.
        </p>
      </template>
    </UPageCard>
    <UPageCard title="Cloudflare" icon="i-simple-icons-cloudflare" variant="subtle">
      <template #description>
        <p class="text-2xl font-semibold text-highlighted">
          From US$5 a month
        </p>
        <p class="mt-2">
          The Workers Paid plan for your account, which includes a monthly usage allowance.
          <ULink :to="site.workersPricing" target="_blank" class="underline">Cloudflare's pricing</ULink>
        </p>
      </template>
    </UPageCard>
    <UPageCard title="Card payments" icon="i-lucide-credit-card" variant="subtle">
      <template #description>
        <p class="text-2xl font-semibold text-highlighted">
          Your provider's fees
        </p>
        <p class="mt-2">
          Whatever your payment provider or card reader charges. Proscenium adds nothing on top.
        </p>
      </template>
    </UPageCard>
  </UPageGrid>
</template>
