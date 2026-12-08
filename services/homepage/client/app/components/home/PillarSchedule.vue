<script setup lang="ts">
import { ArrowRight, CalendarDays, ListTodo, NotebookText, SunMedium } from '@lucide/vue';

const { t } = useI18n();

interface SpecimenSlot {
  id: 'math' | 'physics' | 'biology';
  time: string;
  period: string;
  subject: string;
  course: string;
  room: string;
  oldRoom?: string;
  isNow?: boolean;
}

const slots = computed<SpecimenSlot[]>(() => [
  {
    id: 'biology',
    time: '08:00',
    period: t('home.schedule.slots.p1'),
    subject: t('home.schedule.slots.bio_title'),
    course: 'LK1',
    room: 'N102',
  },
  {
    id: 'math',
    time: '09:50',
    period: t('home.schedule.slots.p3'),
    subject: t('home.schedule.slots.math_title'),
    course: 'GK2',
    room: 'B204',
    oldRoom: 'A104',
    isNow: true,
  },
  {
    id: 'physics',
    time: '11:40',
    period: t('home.schedule.slots.p5'),
    subject: t('home.schedule.slots.phys_title'),
    course: 'GK1',
    room: 'P103',
  },
]);
</script>

<template>
  <section class="page py-(--spacing-section)">
    <div class="grid gap-12 lg:grid-cols-12 lg:items-start">
      <div class="lg:col-span-5">
        <div class="flex items-baseline gap-3">
          <span
            class="font-display text-5xl leading-none font-bold tracking-[-0.04em] text-on-ghost/15 tabular sm:text-6xl"
            aria-hidden="true"
          >
            01
          </span>
          <span class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
            {{ t('home.schedule.eyebrow') }}
          </span>
        </div>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.schedule.title') }}
        </h2>
        <p class="mt-5 text-lede text-on-ghost-muted">
          {{ t('home.schedule.lede') }}
        </p>

        <ul class="mt-8 flex flex-col gap-3 border-t border-ghost-border pt-6 text-sm">
          <li class="flex items-start gap-3">
            <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <span class="text-on-ghost-muted">{{ t('home.schedule.point_1') }}</span>
          </li>
          <li class="flex items-start gap-3">
            <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <span class="text-on-ghost-muted">{{ t('home.schedule.point_2') }}</span>
          </li>
          <li class="flex items-start gap-3">
            <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <span class="text-on-ghost-muted">{{ t('home.schedule.point_3') }}</span>
          </li>
        </ul>
      </div>

      <div class="rounded-3xl bg-surface-subtle p-3 shadow-stage sm:p-5 lg:col-span-7">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="inline-flex items-center gap-1.5 text-sm font-bold text-on-ghost">
              <CalendarDays :size="16" class="text-on-ghost-muted" aria-hidden="true" />
              {{ t('home.schedule.day_label') }}
            </span>
            <span
              class="inline-flex items-center gap-1.5 rounded-full border border-ghost-border bg-surface px-2.5 py-0.5 text-xs font-medium text-on-ghost-muted"
            >
              <SunMedium :size="12" class="text-accent" aria-hidden="true" />
              {{ t('home.schedule.holiday_countdown') }}
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <div
            v-for="slot in slots"
            :key="slot.id"
            class="flex items-center justify-between gap-4 rounded-2xl border px-4 py-3"
            :class="
              slot.isNow ? 'border-accent/35 bg-accent-soft' : 'border-ghost-border bg-surface'
            "
          >
            <div class="flex items-center gap-4">
              <div class="w-12 shrink-0">
                <p class="text-xs font-semibold text-on-ghost tabular">{{ slot.time }}</p>
                <p class="text-[0.6875rem] text-on-ghost-subtle">{{ slot.period }}</p>
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-bold text-on-ghost">{{ slot.subject }}</span>
                  <span
                    class="rounded-full bg-surface-subtle px-2 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
                  >
                    {{ slot.course }}
                  </span>
                </div>
                <div class="mt-0.5 flex items-center gap-1.5 text-xs">
                  <template v-if="slot.oldRoom">
                    <span class="text-danger line-through tabular">{{ slot.oldRoom }}</span>
                    <ArrowRight :size="11" class="text-on-ghost-subtle" aria-hidden="true" />
                    <span class="font-semibold text-on-ghost tabular">{{ slot.room }}</span>
                  </template>
                  <span v-else class="text-on-ghost-muted tabular">{{ slot.room }}</span>
                </div>
              </div>
            </div>

            <span
              v-if="slot.isNow"
              class="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[0.6875rem] font-semibold text-on-accent tabular"
            >
              {{ t('home.schedule.now_label') }}
            </span>
          </div>

          <div
            class="flex items-center justify-between rounded-2xl border border-dashed border-ghost-border px-4 py-3 text-on-ghost-subtle"
          >
            <div class="flex items-center gap-4">
              <span class="w-12 text-xs tabular">12:35</span>
              <span class="text-sm font-medium">{{ t('home.schedule.free_period_label') }}</span>
            </div>
            <span class="text-xs">{{ t('home.schedule.free_period_reason') }}</span>
          </div>
        </div>

        <!-- What the current lesson links to -->
        <div class="mt-3 rounded-2xl border border-ghost-border bg-surface p-4">
          <p class="text-xs font-semibold tracking-wide text-on-ghost-subtle uppercase">
            {{ t('home.schedule.detail.heading') }}
          </p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div class="rounded-xl bg-surface-subtle p-3">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-on-ghost">
                <ListTodo :size="13" class="text-accent" aria-hidden="true" />
                {{ t('home.schedule.detail_tasks_label') }}
              </span>
              <p class="mt-1.5 text-xs text-on-ghost-muted">
                {{ t('home.schedule.detail.tasks') }}
              </p>
            </div>
            <div class="rounded-xl bg-surface-subtle p-3">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-on-ghost">
                <NotebookText :size="13" class="text-accent" aria-hidden="true" />
                {{ t('home.schedule.detail_notes_label') }}
              </span>
              <p class="mt-1.5 text-xs text-on-ghost-muted">
                {{ t('home.schedule.detail.notes') }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
