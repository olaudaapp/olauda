<script setup lang="ts">
import { Check, FileText, NotebookText, Paperclip, Pin } from '@lucide/vue';

const { t } = useI18n();

const tasks = computed(() => [
  {
    id: 'bio',
    done: false,
    pinned: true,
    subject: t('home.tasks.items.bio.subject'),
    type: t('home.tasks.types.exam'),
    isExam: true,
    title: t('home.tasks.items.bio.title'),
    due: t('home.tasks.items.bio.due'),
    isMine: true,
    remark: t('home.tasks.items.bio.remark'),
    files: ['review-sheet.pdf', 'genetics-slides.pptx'],
    noteHint: t('home.tasks.items.bio.note_hint'),
  },
  {
    id: 'math',
    done: false,
    pinned: false,
    subject: t('home.tasks.items.math.subject'),
    type: t('home.tasks.types.homework'),
    isExam: false,
    title: t('home.tasks.items.math.title'),
    due: t('home.tasks.items.math.due'),
    isMine: true,
  },
  {
    id: 'german',
    done: true,
    pinned: false,
    subject: t('home.tasks.items.german.subject'),
    type: t('home.tasks.types.homework'),
    isExam: false,
    title: t('home.tasks.items.german.title'),
    due: t('home.tasks.items.german.due'),
    isMine: true,
  },
  {
    id: 'chem',
    done: false,
    pinned: false,
    subject: t('home.tasks.items.chem.subject'),
    type: t('home.tasks.types.homework'),
    isExam: false,
    title: t('home.tasks.items.chem.title'),
    due: t('home.tasks.items.chem.due'),
    isMine: false,
  },
]);
</script>

<template>
  <section class="border-y border-ghost-border bg-surface-subtle py-(--spacing-section)">
    <div class="page grid gap-12 lg:grid-cols-12 lg:items-start">
      <!-- Specimen -->
      <div
        class="order-2 rounded-3xl border border-ghost-border bg-surface p-3 shadow-stage sm:p-5 lg:order-1 lg:col-span-7"
      >
        <div class="flex flex-col gap-2.5">
          <div
            v-for="task in tasks"
            :key="task.id"
            class="rounded-2xl border border-ghost-border p-4"
            :class="task.isExam ? 'bg-surface-subtle' : 'bg-surface'"
          >
            <div class="flex items-start gap-3">
              <!-- A picture of the app's checkbox, not a control -->
              <span
                class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2"
                :class="
                  task.done ? 'border-action bg-action text-on-action' : 'border-on-ghost-muted'
                "
                aria-hidden="true"
              >
                <Check v-if="task.done" class="size-3.5" :stroke-width="3" />
              </span>

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-semibold text-on-ghost-muted">{{
                      task.subject
                    }}</span>
                    <span
                      class="rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold"
                      :class="
                        task.isExam
                          ? 'bg-danger-soft text-danger'
                          : 'bg-surface-raised text-on-ghost-muted'
                      "
                    >
                      {{ task.type }}
                    </span>
                    <span
                      v-if="!task.isMine"
                      class="rounded-full border border-ghost-border px-2 py-0.5 text-[0.6875rem] text-on-ghost-subtle"
                    >
                      {{ t('home.tasks.other_course') }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2">
                    <span class="text-xs text-on-ghost-muted tabular">{{ task.due }}</span>
                    <Pin v-if="task.pinned" :size="13" class="text-accent" aria-hidden="true" />
                  </div>
                </div>

                <p class="mt-1.5 text-sm font-bold text-on-ghost">
                  {{ task.title }}
                </p>

                <!-- Rich exam extras: moderator remark, collaborative attachments, embedded notes -->
                <div v-if="task.remark" class="mt-3 flex flex-col gap-2.5">
                  <div class="rounded-xl border border-ghost-border bg-surface px-3 py-2 text-xs">
                    <span class="font-semibold text-on-ghost"
                      >{{ t('home.tasks.remark_label') }}:
                    </span>
                    <span class="text-on-ghost-muted">{{ task.remark }}</span>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      v-for="file in task.files"
                      :key="file"
                      class="inline-flex items-center gap-1.5 rounded-full border border-ghost-border bg-surface px-2.5 py-1 text-[0.6875rem] font-medium text-on-ghost-muted"
                    >
                      <Paperclip v-if="file.endsWith('.pptx')" :size="11" aria-hidden="true" />
                      <FileText v-else :size="11" aria-hidden="true" />
                      {{ file }}
                    </span>
                    <span
                      class="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[0.6875rem] font-semibold text-accent"
                    >
                      <NotebookText :size="11" aria-hidden="true" />
                      {{ task.noteHint }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Narrative -->
      <div class="order-1 lg:order-2 lg:col-span-5">
        <div class="flex items-baseline gap-3">
          <span
            class="font-display text-5xl leading-none font-bold tracking-[-0.04em] text-on-ghost/15 tabular sm:text-6xl"
            aria-hidden="true"
          >
            02
          </span>
          <span class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
            {{ t('home.tasks.eyebrow') }}
          </span>
        </div>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.tasks.title') }}
        </h2>
        <p class="mt-5 text-lede text-on-ghost-muted">
          {{ t('home.tasks.lede') }}
        </p>

        <dl class="mt-8 flex flex-col gap-4 border-t border-ghost-border pt-6 text-sm">
          <div>
            <dt class="font-semibold text-on-ghost">{{ t('home.tasks.feature_1_title') }}</dt>
            <dd class="mt-1 text-on-ghost-muted">{{ t('home.tasks.feature_1_body') }}</dd>
          </div>
          <div>
            <dt class="font-semibold text-on-ghost">{{ t('home.tasks.feature_2_title') }}</dt>
            <dd class="mt-1 text-on-ghost-muted">{{ t('home.tasks.feature_2_body') }}</dd>
          </div>
          <div>
            <dt class="font-semibold text-on-ghost">{{ t('home.tasks.feature_3_title') }}</dt>
            <dd class="mt-1 text-on-ghost-muted">{{ t('home.tasks.feature_3_body') }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>
