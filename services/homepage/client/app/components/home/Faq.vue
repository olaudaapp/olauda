<script setup lang="ts">
import { Plus } from '@lucide/vue';
import { CONTACT_EMAIL } from '~/utils/site';

type Message = Parameters<ReturnType<typeof useI18n>['rt']>[0];

interface RawFaqItem {
  q: Message;
  a: Message;
}

const { t, tm, rt } = useI18n();
const rootRef = ref<HTMLElement | null>(null);
const { revealed } = useReveal(rootRef);

const items = computed(() =>
  (tm('home.faq.items') as RawFaqItem[]).map((item) => ({
    q: rt(item.q),
    a: rt(item.a),
  })),
);
</script>

<template>
  <section ref="rootRef" class="page py-(--spacing-section)">
    <div class="grid gap-10 reveal-block lg:grid-cols-12" :class="{ 'reveal-hidden': !revealed }">
      <div class="lg:col-span-4">
        <p class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
          {{ t('home.faq.eyebrow') }}
        </p>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.faq.title') }}
        </h2>
        <p class="mt-4 text-sm leading-relaxed text-on-ghost-muted">
          {{ t('home.faq.contact_prefix') }}
          <a :href="`mailto:${CONTACT_EMAIL}`" class="link font-medium text-on-ghost">
            {{ CONTACT_EMAIL }}
          </a>
        </p>
      </div>

      <div class="border-t border-ghost-border lg:col-span-7 lg:col-start-6">
        <details
          v-for="item in items"
          :key="item.q"
          class="group border-b border-ghost-border py-5"
        >
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold text-on-ghost [&::-webkit-details-marker]:hidden"
          >
            <span>{{ item.q }}</span>
            <span
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-ghost-border text-on-ghost-muted transition-transform duration-200 group-open:rotate-45 group-open:text-on-ghost"
            >
              <Plus :size="15" aria-hidden="true" />
            </span>
          </summary>
          <p class="mt-3 max-w-prose text-sm leading-relaxed text-on-ghost-muted">
            {{ item.a }}
          </p>
        </details>
      </div>
    </div>
  </section>
</template>
