<script setup lang="ts">
import { ArrowRight, Bot, Camera, NotebookText, ShieldCheck, Sparkles } from '@lucide/vue';

const { t } = useI18n();
const localePath = useLocalePath();

const lessons = computed(() => [
  { time: '08:00', period: t('home.schedule.slots.p1'), title: t('home.ai.schedule.lesson_1') },
  { time: '09:50', period: t('home.schedule.slots.p3'), title: t('home.ai.schedule.lesson_2') },
  { time: '11:40', period: t('home.schedule.slots.p5'), title: t('home.ai.schedule.lesson_3') },
]);
</script>

<template>
  <section class="border-t border-ghost-border py-(--spacing-section)">
    <div class="page">
      <div class="max-w-3xl">
        <p class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
          {{ t('home.ai.eyebrow') }}
        </p>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.ai.title') }}
        </h2>
        <p class="mt-4 text-lede text-on-ghost-muted">
          {{ t('home.ai.lede') }}
        </p>
      </div>

      <div class="mt-12 grid gap-4 lg:grid-cols-2">
        <!-- A photo of the timetable becomes the group's schedule -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8"
        >
          <div>
            <h3 class="font-display text-xl font-bold text-on-ghost">
              {{ t('home.ai.schedule.title') }}
            </h3>
            <p class="mt-2.5 text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.ai.schedule.body') }}
            </p>
          </div>

          <div class="mt-6 grid items-center gap-3 sm:grid-cols-[2fr_auto_3fr]">
            <div class="-rotate-2 rounded-2xl border border-ghost-border bg-surface p-3">
              <svg viewBox="0 0 96 64" class="h-20 w-full text-on-ghost-subtle" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="94"
                  height="62"
                  rx="4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1"
                />
                <path
                  d="M1 14 H95 M1 30 H95 M1 46 H95 M20 1 V63 M39 1 V63 M58 1 V63 M77 1 V63"
                  stroke="currentColor"
                  stroke-width="0.8"
                />
                <path
                  d="M24 20 H34 M43 36 H53 M62 20 H72 M24 52 H32 M81 36 H90"
                  stroke="var(--color-accent)"
                  stroke-width="1.6"
                  stroke-linecap="round"
                />
              </svg>
              <p
                class="mt-2 inline-flex items-center gap-1.5 text-[0.6875rem] text-on-ghost-subtle"
              >
                <Camera :size="12" aria-hidden="true" />
                {{ t('home.ai.schedule.photo') }}
              </p>
            </div>

            <ArrowRight
              :size="18"
              class="mx-auto rotate-90 text-accent sm:rotate-0"
              aria-hidden="true"
            />

            <div class="rounded-2xl border border-ghost-border bg-surface p-3.5">
              <ul class="flex flex-col gap-2">
                <li
                  v-for="lesson in lessons"
                  :key="lesson.time"
                  class="flex items-center gap-3 rounded-xl bg-surface-subtle px-3 py-2 text-xs"
                >
                  <span class="w-10 shrink-0 font-semibold text-on-ghost tabular">
                    {{ lesson.time }}
                  </span>
                  <span class="truncate font-medium text-on-ghost">{{ lesson.title }}</span>
                  <span class="ml-auto shrink-0 text-on-ghost-subtle">{{ lesson.period }}</span>
                </li>
              </ul>
              <p class="mt-3 inline-flex items-center gap-1.5 text-[0.6875rem] text-on-ghost-muted">
                <Sparkles :size="12" class="text-accent" aria-hidden="true" />
                {{ t('home.ai.schedule.result') }}
              </p>
            </div>
          </div>
        </article>

        <!-- Photos of the board become a note -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8"
        >
          <div>
            <h3 class="font-display text-xl font-bold text-on-ghost">
              {{ t('home.ai.notes.title') }}
            </h3>
            <p class="mt-2.5 text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.ai.notes.body') }}
            </p>
          </div>

          <div class="mt-6 grid items-center gap-3 sm:grid-cols-[2fr_auto_3fr]">
            <div class="rotate-2 rounded-2xl border border-ghost-border bg-surface p-3">
              <svg viewBox="0 0 96 64" class="h-20 w-full text-on-ghost-subtle" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="94"
                  height="62"
                  rx="4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1"
                />
                <path d="M10 40 H86" stroke="currentColor" stroke-width="0.8" />
                <path
                  d="M18 12 L48 40 L66 60"
                  fill="none"
                  stroke="var(--color-accent)"
                  stroke-width="1.6"
                  stroke-linecap="round"
                />
                <path
                  d="M48 22 V58"
                  stroke="currentColor"
                  stroke-width="0.8"
                  stroke-dasharray="2 2"
                />
                <path
                  d="M60 12 H84 M60 20 H78"
                  stroke="currentColor"
                  stroke-width="1.2"
                  stroke-linecap="round"
                />
              </svg>
              <p
                class="mt-2 inline-flex items-center gap-1.5 text-[0.6875rem] text-on-ghost-subtle"
              >
                <Camera :size="12" aria-hidden="true" />
                {{ t('home.ai.notes.photo') }}
              </p>
            </div>

            <ArrowRight
              :size="18"
              class="mx-auto rotate-90 text-accent sm:rotate-0"
              aria-hidden="true"
            />

            <div class="rounded-2xl border border-ghost-border bg-surface p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-on-ghost">
                  {{ t('home.ai.notes.subject') }}
                </span>
                <span
                  class="rounded-full bg-accent-soft px-2.5 py-0.5 text-[0.6875rem] font-semibold text-accent"
                >
                  {{ t('home.notes.topics.optics') }}
                </span>
              </div>
              <p class="mt-2.5 font-display text-base font-bold text-on-ghost">
                {{ t('home.ai.notes.note_title') }}
              </p>
              <p class="mt-1 text-xs leading-relaxed text-on-ghost-muted">
                {{ t('home.ai.notes.note_excerpt') }}
              </p>
              <p class="mt-3 inline-flex items-center gap-1.5 text-[0.6875rem] text-on-ghost-muted">
                <NotebookText :size="12" class="text-accent" aria-hidden="true" />
                {{ t('home.ai.notes.result') }}
              </p>
            </div>
          </div>
        </article>

        <!-- The user's own AI assistant, set apart from what Olauda does itself -->
        <article
          class="grid gap-6 rounded-3xl border border-dashed border-ghost-border p-6 sm:p-8 lg:col-span-2 lg:grid-cols-12 lg:items-center"
        >
          <div class="lg:col-span-7">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-display text-xl font-bold text-on-ghost">
                {{ t('home.ai.assistant.title') }}
              </h3>
              <span
                class="inline-flex items-center gap-1.5 rounded-full border border-ghost-border bg-surface px-2.5 py-1 text-[0.6875rem] font-medium text-on-ghost-muted"
              >
                <ShieldCheck :size="12" class="text-success" aria-hidden="true" />
                {{ t('home.ai.assistant.safety_badge') }}
              </span>
            </div>
            <p class="mt-2.5 max-w-xl text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.ai.assistant.body') }}
            </p>
            <NuxtLink
              :to="localePath('docs-ai-assistants')"
              class="link mt-4 inline-flex items-center gap-1 text-sm font-medium text-on-ghost"
            >
              <span>{{ t('features.chapters.assistant.docs_link') }}</span>
              <ArrowRight :size="14" aria-hidden="true" />
            </NuxtLink>
          </div>

          <div class="rounded-2xl border border-ghost-border bg-surface p-4 lg:col-span-5">
            <div class="flex items-center gap-2 text-xs font-semibold text-on-ghost">
              <Bot :size="14" class="text-accent" aria-hidden="true" />
              <span>{{ t('home.ai.assistant.prompt') }}</span>
            </div>
            <p class="mt-2.5 text-xs leading-relaxed text-on-ghost-muted">
              {{ t('home.ai.assistant.answer') }}
            </p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
