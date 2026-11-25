<script setup lang="ts">
import {
  ArrowRight,
  CalendarDays,
  Check,
  FileText,
  ListTodo,
  NotebookText,
  Pin,
} from '@lucide/vue';

const { t } = useI18n();

const mode = ref<'olauda' | 'chat'>('olauda');
const worksheetDone = ref(false);
const worksheetShown = ref(true);
const highlightBioNote = ref(false);

const { start: dismissWorksheetLater, stop: keepWorksheet } = useTimeoutFn(
  () => {
    worksheetShown.value = false;
  },
  CHECK_DISMISS_DELAY_MS,
  { immediate: false },
);

function toggleWorksheet() {
  worksheetDone.value = !worksheetDone.value;
  if (worksheetDone.value) dismissWorksheetLater();
  else keepWorksheet();
}

const modeOptions = computed(() => [
  { value: 'olauda' as const, label: t('home.chaos.mode_olauda') },
  { value: 'chat' as const, label: t('home.chaos.mode_chat') },
]);

const chatMessages = computed(() => [
  { sender: 'Maja', time: '09:14', text: t('home.chaos.chat.m1'), mine: false, muted: false },
  {
    sender: '+49 176 ··· 42',
    time: '09:17',
    text: t('home.chaos.chat.m2'),
    mine: false,
    muted: false,
  },
  { sender: 'Noah', time: '09:19', text: t('home.chaos.chat.m3'), mine: true, muted: false },
  { sender: 'Lina', time: '09:24', text: t('home.chaos.chat.m4'), mine: false, muted: false },
  { sender: 'Ben', time: '09:31', text: t('home.chaos.chat.m5'), mine: false, muted: false },
  {
    sender: '+49 151 ··· 88',
    time: '09:38',
    text: t('home.chaos.chat.m6'),
    mine: false,
    muted: true,
  },
]);
</script>

<template>
  <div class="rounded-3xl border border-ghost-border bg-surface-subtle p-2.5 shadow-stage sm:p-4">
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ghost-border bg-surface px-4 py-3 shadow-input"
    >
      <div class="flex items-center gap-3">
        <span class="inline-flex items-center gap-2 text-xs font-semibold text-on-ghost tabular">
          <span class="size-2 rounded-full bg-accent animate-live-pulse" aria-hidden="true" />
          {{ t('home.chaos.clock') }}
        </span>
        <span class="hidden text-xs text-on-ghost-subtle sm:inline" aria-hidden="true">·</span>
        <span class="hidden text-xs text-on-ghost-muted sm:inline">
          {{ t('home.chaos.caption') }}
        </span>
      </div>

      <SegmentedControl
        v-model="mode"
        :options="modeOptions"
        :label="t('home.chaos.switch_label')"
        size="sm"
      />
    </div>

    <div class="mt-3">
      <Transition name="stage-swap" mode="out-in">
        <div v-if="mode === 'olauda'" key="olauda" class="grid gap-3 lg:grid-cols-12">
          <!-- Schedule Snapshot -->
          <div
            class="flex flex-col justify-between rounded-2xl border border-ghost-border bg-surface p-4 shadow-card lg:col-span-5"
          >
            <div>
              <div class="flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-semibold text-on-ghost">
                  <CalendarDays :size="15" class="text-on-ghost-muted" aria-hidden="true" />
                  {{ t('home.chaos.olauda.schedule_label') }}
                </span>
                <span class="text-xs text-on-ghost-subtle tabular">
                  {{ t('home.chaos.olauda.group_badge') }}
                </span>
              </div>

              <div class="mt-4 flex flex-col gap-2">
                <!-- Past lesson -->
                <div
                  class="flex items-center justify-between rounded-xl border border-ghost-border px-3 py-2.5 opacity-65"
                >
                  <div class="flex items-center gap-3">
                    <span class="w-10 text-xs text-on-ghost-muted tabular">08:00</span>
                    <div>
                      <p class="text-sm font-semibold text-on-ghost">
                        {{ t('home.chaos.olauda.lesson_1') }}
                      </p>
                      <p class="text-xs text-on-ghost-muted">C104</p>
                    </div>
                  </div>
                  <span class="text-xs text-on-ghost-subtle">
                    {{ t('home.chaos.olauda.done_label') }}
                  </span>
                </div>

                <!-- Live lesson with room change -->
                <div
                  class="relative overflow-hidden rounded-xl border border-accent/40 bg-accent-soft px-3 py-3"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-3">
                      <span class="pt-0.5 text-xs font-semibold text-accent tabular">09:50</span>
                      <div>
                        <p class="text-sm font-bold text-on-ghost">
                          {{ t('home.chaos.olauda.lesson_2') }}
                        </p>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span class="text-danger line-through tabular">A104</span>
                          <ArrowRight :size="11" class="text-on-ghost-subtle" aria-hidden="true" />
                          <span class="font-semibold text-on-ghost tabular">B204</span>
                          <span
                            class="rounded-full bg-danger-soft px-2 py-0.5 text-[0.6875rem] font-medium text-danger"
                          >
                            {{ t('home.chaos.olauda.room_changed') }}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span
                      class="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[0.6875rem] font-semibold text-on-accent tabular"
                    >
                      {{ t('home.chaos.olauda.now_badge') }}
                    </span>
                  </div>
                </div>

                <!-- Next lesson with notes badge -->
                <div
                  class="flex items-center justify-between rounded-xl border border-ghost-border px-3 py-2.5"
                >
                  <div class="flex items-center gap-3">
                    <span class="w-10 text-xs text-on-ghost-muted tabular">11:40</span>
                    <div>
                      <p class="text-sm font-semibold text-on-ghost">
                        {{ t('home.chaos.olauda.lesson_3') }}
                      </p>
                      <p class="text-xs text-on-ghost-muted">P103</p>
                    </div>
                  </div>
                  <span
                    class="rounded-full border border-ghost-border bg-surface-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
                  >
                    {{ t('home.chaos.olauda.notes_chip') }}
                  </span>
                </div>

                <!-- Free period -->
                <div
                  class="flex items-center justify-between rounded-xl border border-dashed border-ghost-border px-3 py-2 text-on-ghost-subtle"
                >
                  <div class="flex items-center gap-3">
                    <span class="w-10 text-xs tabular">12:35</span>
                    <span class="text-xs font-medium">
                      {{ t('home.chaos.olauda.free_period') }}
                    </span>
                  </div>
                  <span class="text-[0.6875rem]">{{ t('home.chaos.olauda.my_courses_tag') }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Tasks Snapshot -->
          <div
            class="flex flex-col justify-between rounded-2xl border border-ghost-border bg-surface p-4 shadow-card lg:col-span-4"
          >
            <div>
              <div class="flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-semibold text-on-ghost">
                  <ListTodo :size="15" class="text-on-ghost-muted" aria-hidden="true" />
                  {{ t('home.chaos.olauda.tasks_label') }}
                </span>
                <span class="text-xs text-on-ghost-subtle">
                  {{ t('home.chaos.olauda.personal_tag') }}
                </span>
              </div>

              <div class="mt-4 flex flex-col">
                <!-- Pinned Exam -->
                <div class="rounded-xl border border-ghost-border bg-surface-subtle p-3.5">
                  <div class="flex items-center justify-between gap-2">
                    <span
                      class="rounded-full bg-danger-soft px-2.5 py-0.5 text-[0.6875rem] font-semibold text-danger"
                    >
                      {{ t('home.chaos.olauda.exam_badge') }}
                    </span>
                    <span
                      class="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-on-ghost-muted"
                    >
                      <Pin :size="11" aria-hidden="true" />
                      {{ t('home.chaos.olauda.pinned_badge') }}
                    </span>
                  </div>

                  <p class="mt-2.5 text-sm font-bold text-on-ghost">
                    {{ t('home.chaos.olauda.exam_title') }}
                  </p>
                  <p class="mt-0.5 text-xs text-on-ghost-muted">
                    {{ t('home.chaos.olauda.exam_meta') }}
                  </p>

                  <button
                    type="button"
                    class="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ghost-border bg-surface px-2.5 py-1 text-xs font-medium text-on-ghost transition-colors hover:border-accent hover:text-accent"
                    @click="highlightBioNote = !highlightBioNote"
                  >
                    <NotebookText :size="12" aria-hidden="true" />
                    <span>{{ t('home.chaos.olauda.exam_notes_link') }}</span>
                  </button>
                </div>

                <!-- Checkable Homework: the card itself folds, its gap (a margin) with it -->
                <Transition :css="false" @leave="collapseHeight">
                  <button
                    v-if="worksheetShown"
                    type="button"
                    class="mt-2.5 flex w-full cursor-pointer items-start gap-3 rounded-xl border border-ghost-border p-3.5 text-left transition-colors hover:bg-surface-subtle"
                    :aria-pressed="worksheetDone"
                    @click="toggleWorksheet"
                  >
                    <span
                      class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                      :class="
                        worksheetDone
                          ? 'border-action bg-action text-on-action'
                          : 'border-ghost-border bg-surface'
                      "
                    >
                      <Check v-if="worksheetDone" :size="12" aria-hidden="true" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="text-sm font-semibold text-on-ghost">
                        {{ t('home.chaos.olauda.homework_title') }}
                      </p>
                      <p class="mt-0.5 text-xs text-on-ghost-muted">
                        {{ t('home.chaos.olauda.homework_meta') }}
                      </p>
                    </div>
                  </button>
                </Transition>
              </div>
            </div>

            <p class="mt-4 text-xs text-on-ghost-subtle">
              {{ t('home.chaos.olauda.try_check_hint') }}
            </p>
          </div>

          <!-- Latest Note Snapshot -->
          <div
            class="flex flex-col justify-between rounded-2xl border p-4 shadow-card transition-colors lg:col-span-3"
            :class="
              highlightBioNote ? 'border-accent bg-accent-soft' : 'border-ghost-border bg-surface'
            "
          >
            <div>
              <div class="flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-semibold text-on-ghost">
                  <NotebookText :size="15" class="text-on-ghost-muted" aria-hidden="true" />
                  {{ t('home.chaos.olauda.notes_label') }}
                </span>
                <span class="text-xs text-on-ghost-subtle">
                  {{ t('home.chaos.olauda.note_lesson') }}
                </span>
              </div>

              <!-- Physics optics board schematic -->
              <div
                class="mt-4 overflow-hidden rounded-xl border border-ghost-border bg-surface-subtle p-3"
              >
                <svg viewBox="0 0 200 84" class="h-20 w-full text-on-ghost" aria-hidden="true">
                  <rect
                    x="0"
                    y="42"
                    width="200"
                    height="42"
                    fill="currentColor"
                    fill-opacity="0.045"
                  />
                  <line
                    x1="8"
                    y1="42"
                    x2="192"
                    y2="42"
                    stroke="currentColor"
                    stroke-opacity="0.24"
                    stroke-width="1"
                  />
                  <line
                    x1="92"
                    y1="6"
                    x2="92"
                    y2="78"
                    stroke="currentColor"
                    stroke-opacity="0.3"
                    stroke-dasharray="3 3"
                    stroke-width="1"
                  />
                  <path
                    d="M 74 34 A 20 20 0 0 1 92 22"
                    fill="none"
                    stroke="currentColor"
                    stroke-opacity="0.35"
                    stroke-width="1"
                  />
                  <path
                    d="M 92 60 A 18 18 0 0 0 103 57"
                    fill="none"
                    stroke="currentColor"
                    stroke-opacity="0.35"
                    stroke-width="1"
                  />
                  <line
                    x1="28"
                    y1="14"
                    x2="92"
                    y2="42"
                    stroke="var(--color-accent)"
                    stroke-width="2.2"
                    stroke-linecap="round"
                  />
                  <line
                    x1="92"
                    y1="42"
                    x2="132"
                    y2="74"
                    stroke="var(--color-accent)"
                    stroke-width="2.2"
                    stroke-linecap="round"
                  />
                  <circle cx="92" cy="42" r="3.5" fill="var(--color-accent)" />
                  <text
                    x="110"
                    y="20"
                    fill="currentColor"
                    fill-opacity="0.62"
                    font-size="8.5"
                    font-family="ui-sans-serif, system-ui, sans-serif"
                  >
                    n₁ · sin α = n₂ · sin β
                  </text>
                </svg>
              </div>

              <p class="mt-3 text-sm font-bold text-on-ghost">
                {{
                  highlightBioNote
                    ? t('home.chaos.olauda.bio_note_title')
                    : t('home.chaos.olauda.note_title')
                }}
              </p>
              <p class="mt-1 text-xs text-on-ghost-muted">
                {{
                  highlightBioNote
                    ? t('home.chaos.olauda.bio_note_meta')
                    : t('home.chaos.olauda.note_meta')
                }}
              </p>
            </div>

            <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span
                class="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-1 text-[0.6875rem] font-medium text-on-ghost-muted"
              >
                <FileText :size="11" aria-hidden="true" />
                slides.pdf
              </span>
              <span class="text-[0.6875rem] text-on-ghost-subtle">quiet-falcon</span>
            </div>
          </div>
        </div>

        <!-- Class Chat Mode -->
        <div
          v-else
          key="chat"
          class="mx-auto max-w-2xl rounded-2xl border border-ghost-border bg-surface p-4 shadow-card sm:p-5"
        >
          <div class="flex items-center justify-between border-b border-ghost-border pb-3">
            <div class="flex items-center gap-2.5">
              <!-- Placeholder group photo: CC0, "Group Photograph of Students Celebrating
                   International Peace Day at GSU 2026" by Umar Parouq, Wikimedia Commons -->
              <img
                src="/images/chat-group.jpg"
                alt=""
                width="32"
                height="32"
                class="size-8 shrink-0 rounded-full bg-surface-raised object-cover"
              />
              <div>
                <p class="text-sm font-bold text-on-ghost">
                  {{ t('home.chaos.chat.group_name') }}
                </p>
                <p class="text-xs text-on-ghost-subtle">
                  {{ t('home.chaos.chat.members_meta') }}
                </p>
              </div>
            </div>
            <span
              class="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger tabular"
            >
              {{ t('home.chaos.chat.unread_badge') }}
            </span>
          </div>

          <div
            class="my-2.5 flex items-center gap-3 text-[0.6875rem] font-medium text-on-ghost-subtle"
          >
            <span class="h-px flex-1 bg-ghost-border" aria-hidden="true" />
            <span>{{ t('home.chaos.chat.scroll_hint') }}</span>
            <span class="h-px flex-1 bg-ghost-border" aria-hidden="true" />
          </div>

          <div class="flex flex-col gap-2">
            <div
              v-for="(msg, idx) in chatMessages"
              :key="idx"
              class="flex"
              :class="msg.mine ? 'justify-end' : 'justify-start'"
            >
              <div
                class="max-w-[85%] rounded-2xl px-3.5 py-2 text-sm"
                :class="
                  msg.mine
                    ? 'rounded-br-sm bg-accent text-on-accent'
                    : [
                        'rounded-bl-sm bg-surface-raised',
                        msg.muted ? 'text-on-ghost-subtle' : 'text-on-ghost',
                      ]
                "
              >
                <div
                  class="flex items-baseline gap-4"
                  :class="msg.mine ? 'justify-end' : 'justify-between'"
                >
                  <span v-if="!msg.mine" class="text-[0.6875rem] font-semibold text-on-ghost-muted">
                    {{ msg.sender }}
                  </span>
                  <span
                    class="text-[0.625rem] tabular"
                    :class="msg.mine ? 'text-on-accent/70' : 'text-on-ghost-subtle'"
                    >{{ msg.time }}</span
                  >
                </div>
                <p class="mt-0.5 leading-snug">{{ msg.text }}</p>
              </div>
            </div>
          </div>

          <div
            class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-ghost-border px-3.5 py-2.5 text-xs text-on-ghost-muted"
          >
            <span>{{ t('home.chaos.chat.verdict') }}</span>
            <button
              type="button"
              class="cursor-pointer font-semibold text-accent hover:underline"
              @click="mode = 'olauda'"
            >
              {{ t('home.chaos.chat.switch_back') }}
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>
