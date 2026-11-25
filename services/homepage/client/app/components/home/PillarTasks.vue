<script setup lang="ts">
import { Check, FileText, NotebookText, Paperclip, Pin } from '@lucide/vue';

const { t } = useI18n();
const rootRef = ref<HTMLElement | null>(null);
const { revealed } = useReveal(rootRef);

const scope = ref<'mine' | 'all'>('mine');
// On from the start, so checking a task off shows it leaving the list, as it does in the app.
const hideCompleted = ref(true);

const scopeOptions = computed(() => [
  { value: 'mine' as const, label: t('home.tasks.scope_mine') },
  { value: 'all' as const, label: t('home.tasks.scope_all') },
]);

type TaskId = 'bio' | 'math' | 'german' | 'chem';

const taskState = reactive<Record<TaskId, { done: boolean; pinned: boolean }>>({
  bio: { done: false, pinned: true },
  math: { done: false, pinned: false },
  german: { done: true, pinned: false },
  chem: { done: false, pinned: false },
});

/** Checked while completed tasks are hidden, but still showing their tick before they leave. */
const leavingSoon = reactive(new Set<TaskId>());
/** Leave the list by folding away; anything else (a filter change) leaves at once. */
const collapsing = new Set<string>();
const dismissTimers = new Map<TaskId, ReturnType<typeof setTimeout>>();

function cancelDismissal(id: TaskId) {
  clearTimeout(dismissTimers.get(id));
  dismissTimers.delete(id);
  leavingSoon.delete(id);
}

function toggleDone(id: TaskId) {
  const state = taskState[id];
  state.done = !state.done;
  cancelDismissal(id);
  if (!state.done || !hideCompleted.value) return;

  leavingSoon.add(id);
  dismissTimers.set(
    id,
    setTimeout(() => {
      dismissTimers.delete(id);
      collapsing.add(id);
      leavingSoon.delete(id);
    }, CHECK_DISMISS_DELAY_MS),
  );
}

function leaveTask(el: Element, done: () => void) {
  const id = el instanceof HTMLElement ? el.dataset.taskId : undefined;
  if (id && collapsing.delete(id)) collapseHeight(el, done);
  else done();
}

watch(hideCompleted, () => {
  for (const id of [...dismissTimers.keys()]) cancelDismissal(id);
  collapsing.clear();
});
onBeforeUnmount(() => {
  for (const id of [...dismissTimers.keys()]) cancelDismissal(id);
});

/** The card below the first steps into its place; its gap closes on the collapse's curve. */
const rowSpacingTransition = collapseTransition('margin-top');

const tasks = computed(() => {
  const list = [
    {
      id: 'bio' as const,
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
      id: 'math' as const,
      subject: t('home.tasks.items.math.subject'),
      type: t('home.tasks.types.homework'),
      isExam: false,
      title: t('home.tasks.items.math.title'),
      due: t('home.tasks.items.math.due'),
      isMine: true,
    },
    {
      id: 'german' as const,
      subject: t('home.tasks.items.german.subject'),
      type: t('home.tasks.types.homework'),
      isExam: false,
      title: t('home.tasks.items.german.title'),
      due: t('home.tasks.items.german.due'),
      isMine: true,
    },
    {
      id: 'chem' as const,
      subject: t('home.tasks.items.chem.subject'),
      type: t('home.tasks.types.homework'),
      isExam: false,
      title: t('home.tasks.items.chem.title'),
      due: t('home.tasks.items.chem.due'),
      isMine: false,
    },
  ];

  return list
    .filter((item) => (scope.value === 'all' ? true : item.isMine))
    .filter((item) => !hideCompleted.value || !taskState[item.id].done || leavingSoon.has(item.id))
    .sort((a, b) => Number(taskState[b.id].pinned) - Number(taskState[a.id].pinned));
});
</script>

<template>
  <section
    ref="rootRef"
    class="border-y border-ghost-border bg-surface-subtle py-(--spacing-section)"
  >
    <div
      class="page grid gap-12 reveal-block lg:grid-cols-12 lg:items-start"
      :class="{ 'reveal-hidden': !revealed }"
    >
      <!-- Specimen -->
      <div
        class="order-2 rounded-3xl border border-ghost-border bg-surface p-3 shadow-stage sm:p-5 lg:order-1 lg:col-span-7"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
          <SegmentedControl
            v-model="scope"
            :options="scopeOptions"
            :label="t('home.tasks.scope_label')"
            size="sm"
          />

          <button
            type="button"
            class="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors"
            :class="
              hideCompleted
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-ghost-border bg-surface-subtle text-on-ghost-muted hover:text-on-ghost'
            "
            :aria-pressed="hideCompleted"
            @click="hideCompleted = !hideCompleted"
          >
            <Check :size="13" aria-hidden="true" />
            <span>{{ t('home.tasks.hide_completed') }}</span>
          </button>
        </div>

        <TransitionGroup tag="div" class="flex flex-col" :css="false" @leave="leaveTask">
          <!-- Spaced by margin, not gap, so a leaving card takes its gap along as it folds away -->
          <div
            v-for="task in tasks"
            :key="task.id"
            :data-task-id="task.id"
            class="mt-2.5 rounded-2xl border border-ghost-border p-4 first:mt-0"
            :class="task.isExam ? 'bg-surface-subtle' : 'bg-surface'"
            :style="{ transition: rowSpacingTransition }"
          >
            <div class="flex items-start gap-3">
              <button
                type="button"
                class="mt-0.5 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors"
                :class="
                  taskState[task.id].done
                    ? 'border-action bg-action text-on-action'
                    : 'border-ghost-border bg-surface hover:border-on-ghost'
                "
                :aria-label="task.title"
                :aria-pressed="taskState[task.id].done"
                @click="toggleDone(task.id)"
              >
                <Check v-if="taskState[task.id].done" :size="12" aria-hidden="true" />
              </button>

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
                    <button
                      type="button"
                      class="inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors"
                      :class="
                        taskState[task.id].pinned
                          ? 'bg-accent-soft text-accent'
                          : 'text-on-ghost-subtle hover:bg-ghost-hover hover:text-on-ghost'
                      "
                      :aria-label="t('home.tasks.pin_action')"
                      :aria-pressed="taskState[task.id].pinned"
                      @click="taskState[task.id].pinned = !taskState[task.id].pinned"
                    >
                      <Pin :size="13" aria-hidden="true" />
                    </button>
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
        </TransitionGroup>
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
