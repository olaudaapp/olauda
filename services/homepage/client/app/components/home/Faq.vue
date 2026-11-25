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
const { isOpen, toggle, sync } = useAnimatedDetails();
/** The icon turns on the same curve as the answer's height. */
const iconTransition = ['rotate', 'color'].map(collapseTransition).join(', ');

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
          class="border-b border-ghost-border py-5"
          @toggle="sync($event, item.q)"
        >
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold text-on-ghost [&::-webkit-details-marker]:hidden"
            @click="toggle($event, item.q)"
          >
            <span>{{ item.q }}</span>
            <span
              class="inline-flex shrink-0"
              :class="isOpen(item.q) ? 'rotate-45 text-on-ghost' : 'text-on-ghost-muted'"
              :style="{ transition: iconTransition }"
            >
              <Plus :size="20" aria-hidden="true" />
            </span>
          </summary>
          <div data-details-content class="overflow-hidden">
            <p class="max-w-prose pt-3 text-sm leading-relaxed text-on-ghost-muted">
              {{ item.a }}
            </p>
          </div>
        </details>
      </div>
    </div>
  </section>
</template>
