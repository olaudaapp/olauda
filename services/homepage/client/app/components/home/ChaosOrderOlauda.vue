<script setup lang="ts">
import { CalendarDays, FileText, ListTodo, NotebookText, Pin } from '@lucide/vue';
import type { MorphActorId } from '~/utils/chaosMorph';

const props = defineProps<{
  /** True during the morph so cards draw their SVG perimeter and bloom in. */
  drawing: boolean;
  /** True during the invisible layout-measurement pass right before morphing. */
  measuring: boolean;
  /** Set of morph actor IDs that have landed in their exact destination slot. */
  landedActors: ReadonlySet<MorphActorId>;
  /** Flips true right when the user's "already studied" bubble strikes the exam checkbox. */
  examDone: boolean;
  /** Triggers the confirmation halo burst on the exam checkbox. */
  examImpact: boolean;
  /** Triggers the animated strikethrough across old room A104 when B204 lands. */
  roomStrikeActive: boolean;
  /** Triggers the cobalt refraction laser ray draw when the board photo sharpens in. */
  opticsRayActive: boolean;
}>();

const emit = defineEmits<{
  'update:examDone': [value: boolean];
}>();

const { t } = useI18n();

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

function isActorVisible(id: MorphActorId): boolean {
  if (props.measuring || !props.drawing) return true;
  return props.landedActors.has(id);
}

/**
 * Keeps cards invisible (without animating down) on the first frame of morphing so the
 * phone clears cleanly, then blooms surfaces open inside their traced cobalt borders.
 */
const chromeStage = ref<'hidden' | 'drawn'>('hidden');
let chromeTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => [props.drawing, props.measuring] as const,
  ([isDrawing, isMeasuring]) => {
    if (chromeTimer) {
      clearTimeout(chromeTimer);
      chromeTimer = null;
    }
    if (isMeasuring) {
      chromeStage.value = 'hidden';
    } else if (isDrawing) {
      chromeStage.value = 'hidden';
      chromeTimer = setTimeout(() => {
        chromeStage.value = 'drawn';
      }, 240);
    } else {
      chromeStage.value = 'drawn';
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (chromeTimer) clearTimeout(chromeTimer);
});

const cardsRevealed = computed(() => props.measuring || chromeStage.value === 'drawn');
const bloomActive = computed(() => props.drawing && chromeStage.value === 'drawn');

const cardSurfaceTransition = computed(() =>
  bloomActive.value
    ? 'transition-[opacity,transform,scale,translate] duration-550 ease-[cubic-bezier(0.16,1,0.3,1)]'
    : '',
);

const noteSurfaceTransition = computed(() =>
  bloomActive.value
    ? 'transition-[background-color,border-color,opacity,transform,scale,translate] duration-550 ease-[cubic-bezier(0.16,1,0.3,1)]'
    : 'transition-colors duration-300',
);

const itemTransition = computed(() =>
  bloomActive.value
    ? 'transition-[opacity,transform,scale,translate] duration-480 ease-[cubic-bezier(0.16,1,0.3,1)]'
    : '',
);
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-12">
    <!-- 1. SCHEDULE CARD -->
    <div class="relative lg:col-span-5">
      <!-- Architectural blueprint perimeter traces on clean canvas before surface blooms -->
      <svg
        v-if="drawing && !measuring"
        class="pointer-events-none absolute -inset-px z-10 size-[calc(100%+2px)] overflow-visible"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="calc(100% - 2px)"
          height="calc(100% - 2px)"
          rx="24"
          ry="24"
          fill="none"
          stroke="var(--color-accent)"
          stroke-width="1.5"
          pathLength="1"
          class="chaos-card-trace"
          style="--trace-delay: 120ms"
        />
      </svg>

      <div
        class="h-full rounded-2xl border border-ghost-border bg-surface p-5 shadow-card"
        :class="[
          cardSurfaceTransition,
          cardsRevealed
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-1.5 scale-[0.988] opacity-0',
        ]"
        :style="bloomActive ? { transitionDelay: '30ms' } : undefined"
      >
        <span class="flex items-center gap-2 text-sm font-semibold text-on-ghost">
          <CalendarDays :size="20" aria-hidden="true" />
          {{ t('home.chaos.olauda.schedule_label') }}
        </span>

        <div class="mt-4 flex flex-col gap-2">
          <!-- Past lesson -->
          <div
            class="flex items-center gap-2"
            :class="[
              itemTransition,
              cardsRevealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
            ]"
            :style="bloomActive ? { transitionDelay: '180ms' } : undefined"
          >
            <span class="w-12 shrink-0 text-center text-xs text-on-ghost-muted tabular">08:00</span>
            <div class="min-w-0 flex-1 rounded-xl border border-ghost-border px-3 py-2.5">
              <p class="text-base font-bold text-on-ghost">
                {{ t('home.chaos.olauda.lesson_1') }}
              </p>
              <p class="text-sm text-on-ghost-muted">C104</p>
            </div>
          </div>

          <!-- Live lesson with room change (receives Math + B204) -->
          <div class="flex items-center gap-2">
            <span
              class="w-12 shrink-0 rounded-full bg-accent py-0.5 text-center text-xs font-semibold text-on-accent tabular"
              :class="[
                itemTransition,
                cardsRevealed ? 'scale-100 opacity-100' : 'scale-90 opacity-0',
              ]"
              :style="bloomActive ? { transitionDelay: '220ms' } : undefined"
            >
              09:50
            </span>
            <div
              class="flex min-w-0 flex-1 items-start justify-between gap-2 rounded-xl border border-action bg-action px-3 py-3"
              :class="[
                itemTransition,
                cardsRevealed ? 'scale-100 opacity-100' : 'scale-[0.97] opacity-0',
              ]"
              :style="bloomActive ? { transitionDelay: '130ms' } : undefined"
            >
              <div>
                <p class="text-base font-bold text-on-action">
                  <span
                    data-morph-dst="math"
                    class="inline-block"
                    :class="isActorVisible('math') ? 'opacity-100' : 'opacity-0'"
                  >
                    {{ t('home.chaos.olauda.lesson_2') }}
                  </span>
                </p>
                <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm">
                  <span class="relative inline-block text-on-action-muted">
                    A104
                    <span
                      v-if="roomStrikeActive || !drawing"
                      class="pointer-events-none absolute top-1/2 right-0 left-0 h-[1.5px] -translate-y-1/2 bg-current"
                      :class="{ 'chaos-strike-line': drawing && roomStrikeActive }"
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    data-morph-dst="room"
                    class="inline-block font-semibold text-on-action"
                    :class="isActorVisible('room') ? 'opacity-100' : 'opacity-0'"
                  >
                    B204
                  </span>
                </div>
              </div>
              <span
                class="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[0.6875rem] font-semibold text-on-accent tabular"
                :class="[
                  itemTransition,
                  cardsRevealed ? 'scale-100 opacity-100' : 'scale-90 opacity-0',
                ]"
                :style="bloomActive ? { transitionDelay: '340ms' } : undefined"
              >
                {{ t('home.chaos.olauda.now_badge') }}
              </span>
            </div>
          </div>

          <!-- Free period -->
          <div
            class="flex items-center gap-2"
            :class="[
              itemTransition,
              cardsRevealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
            ]"
            :style="bloomActive ? { transitionDelay: '280ms' } : undefined"
          >
            <span class="w-12 shrink-0 text-center text-xs text-on-ghost-muted tabular">11:40</span>
            <p class="px-3 py-2 text-base font-bold text-on-ghost">
              {{ t('home.chaos.olauda.free_period') }}
            </p>
          </div>

          <!-- Lesson with notes badge (receives Physics) -->
          <div
            class="flex items-center gap-2"
            :class="[
              itemTransition,
              cardsRevealed ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
            ]"
            :style="bloomActive ? { transitionDelay: '250ms' } : undefined"
          >
            <span class="w-12 shrink-0 text-center text-xs text-on-ghost-muted tabular">12:35</span>
            <div
              class="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-ghost-border px-3 py-2.5"
            >
              <div>
                <p class="text-base font-bold text-on-ghost">
                  <span
                    data-morph-dst="physics"
                    class="inline-block"
                    :class="isActorVisible('physics') ? 'opacity-100' : 'opacity-0'"
                  >
                    {{ t('home.chaos.olauda.lesson_3') }}
                  </span>
                </p>
                <p class="text-sm text-on-ghost-muted">P103</p>
              </div>
              <span
                class="shrink-0 rounded-full border border-ghost-border bg-surface-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
              >
                {{ t('home.chaos.olauda.notes_chip') }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. TASKS CARD -->
    <div class="relative lg:col-span-4">
      <svg
        v-if="drawing && !measuring"
        class="pointer-events-none absolute -inset-px z-10 size-[calc(100%+2px)] overflow-visible"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="calc(100% - 2px)"
          height="calc(100% - 2px)"
          rx="24"
          ry="24"
          fill="none"
          stroke="var(--color-accent)"
          stroke-width="1.5"
          pathLength="1"
          class="chaos-card-trace"
          style="--trace-delay: 190ms"
        />
      </svg>

      <div
        class="h-full rounded-2xl border border-ghost-border bg-surface p-5 shadow-card"
        :class="[
          cardSurfaceTransition,
          cardsRevealed
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-1.5 scale-[0.988] opacity-0',
        ]"
        :style="bloomActive ? { transitionDelay: '100ms' } : undefined"
      >
        <span class="flex items-center gap-2 text-sm font-semibold text-on-ghost">
          <ListTodo :size="20" aria-hidden="true" />
          {{ t('home.chaos.olauda.tasks_label') }}
        </span>

        <div class="mt-4 flex flex-col">
          <!-- Pinned Exam (receives user bubble -> checked BaseCheckbox, Genetics & Meiosis, Thu Period 1-2) -->
          <div class="relative">
            <!-- Pinpoint 20x20 measurement target aligned with BaseCheckbox's visual circle -->
            <span
              data-morph-dst="examCheck"
              class="pointer-events-none absolute top-0 left-0 size-5 rounded-full"
              aria-hidden="true"
            />

            <!-- Expanding confirmation pulse ring when the morphed bubble locks into the checkbox -->
            <span
              v-if="examImpact"
              class="chaos-ring-pop pointer-events-none absolute top-[10px] left-[10px] z-20 size-5 rounded-full border-2 border-accent"
              aria-hidden="true"
            />

            <BaseCheckbox
              :checked="examDone"
              class="w-full"
              @change="emit('update:examDone', !examDone)"
            >
              <span
                class="flex items-start justify-between gap-2 text-lg/snug font-bold text-on-ghost"
              >
                <span
                  data-morph-dst="examTitle"
                  class="inline-block"
                  :class="isActorVisible('examTitle') ? 'opacity-100' : 'opacity-0'"
                >
                  {{ t('home.chaos.olauda.exam_title') }}
                </span>
                <Pin
                  :size="18"
                  class="mt-0.5 shrink-0 fill-current text-on-ghost-muted"
                  :class="[
                    itemTransition,
                    cardsRevealed ? 'rotate-0 opacity-100' : '-rotate-24 opacity-0',
                  ]"
                  :style="bloomActive ? { transitionDelay: '360ms' } : undefined"
                  aria-hidden="true"
                />
              </span>
              <span class="mt-1 block text-base/snug text-on-ghost-muted">
                <span
                  :class="[itemTransition, cardsRevealed ? 'opacity-100' : 'opacity-0']"
                  :style="bloomActive ? { transitionDelay: '300ms' } : undefined"
                >
                  {{ t('home.chaos.olauda.exam_course') }} ·
                </span>
                <span
                  data-morph-dst="examDate"
                  class="inline-block"
                  :class="isActorVisible('examDate') ? 'opacity-100' : 'opacity-0'"
                >
                  {{ t('home.chaos.olauda.exam_when') }}
                </span>
              </span>
            </BaseCheckbox>

            <button
              type="button"
              class="mt-3 ml-8 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              :class="[
                bloomActive
                  ? 'transition-[color,background-color,border-color,opacity,transform] duration-400'
                  : 'transition-colors',
                highlightBioNote
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-ghost-border bg-surface text-on-ghost hover:border-accent hover:text-accent',
                cardsRevealed ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0',
              ]"
              :style="bloomActive ? { transitionDelay: '340ms' } : undefined"
              :aria-pressed="highlightBioNote"
              @click="highlightBioNote = !highlightBioNote"
            >
              <NotebookText :size="12" aria-hidden="true" />
              <span>{{ t('home.chaos.olauda.exam_notes_link') }}</span>
            </button>
          </div>

          <!-- Checkable Homework (receives Worksheet p. 42, nos. 1-4) -->
          <Transition :css="false" @leave="collapseHeight">
            <div v-if="worksheetShown" class="mt-4">
              <div
                class="mr-3 ml-8 origin-left border-t border-ghost-border"
                :class="[itemTransition, cardsRevealed ? 'scale-x-100' : 'scale-x-0']"
                :style="bloomActive ? { transitionDelay: '280ms' } : undefined"
                aria-hidden="true"
              />
              <BaseCheckbox :checked="worksheetDone" class="w-full pt-4" @change="toggleWorksheet">
                <span class="block text-lg/snug font-bold text-on-ghost">
                  <span
                    data-morph-dst="homework"
                    class="inline-block"
                    :class="isActorVisible('homework') ? 'opacity-100' : 'opacity-0'"
                  >
                    {{ t('home.chaos.olauda.homework_title') }}
                  </span>
                </span>
                <span
                  class="mt-1 block text-base/snug text-on-ghost-muted"
                  :class="[itemTransition, cardsRevealed ? 'opacity-100' : 'opacity-0']"
                  :style="bloomActive ? { transitionDelay: '380ms' } : undefined"
                >
                  {{ t('home.chaos.olauda.homework_meta') }}
                </span>
              </BaseCheckbox>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <!-- 3. LATEST NOTE CARD -->
    <div class="relative lg:col-span-3">
      <svg
        v-if="drawing && !measuring"
        class="pointer-events-none absolute -inset-px z-10 size-[calc(100%+2px)] overflow-visible"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="calc(100% - 2px)"
          height="calc(100% - 2px)"
          rx="24"
          ry="24"
          fill="none"
          stroke="var(--color-accent)"
          stroke-width="1.5"
          pathLength="1"
          class="chaos-card-trace"
          style="--trace-delay: 260ms"
        />
      </svg>

      <div
        class="flex h-full flex-col justify-between rounded-2xl border p-5 shadow-card"
        :class="[
          noteSurfaceTransition,
          highlightBioNote ? 'border-accent bg-accent-soft' : 'border-ghost-border bg-surface',
          cardsRevealed
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-1.5 scale-[0.988] opacity-0',
        ]"
        :style="bloomActive ? { transitionDelay: '170ms' } : undefined"
      >
        <div>
          <span class="flex items-center gap-2 text-sm font-semibold text-on-ghost">
            <NotebookText :size="20" aria-hidden="true" />
            {{ t('home.chaos.olauda.notes_label') }}
          </span>

          <!-- Physics optics schematic (receives Ben's blurry crooked chat photo!) -->
          <div
            data-morph-dst="boardPhoto"
            class="mt-4 h-[104px] overflow-hidden rounded-xl border border-ghost-border bg-surface-subtle p-3"
            :class="isActorVisible('boardPhoto') ? 'opacity-100' : 'opacity-0'"
          >
            <HomeChaosOrderOpticsSvg variant="clean" :animate-ray="opticsRayActive" />
          </div>

          <p class="mt-3 text-base font-bold text-on-ghost">
            <span
              data-morph-dst="noteTitle"
              class="inline-block"
              :class="isActorVisible('noteTitle') ? 'opacity-100' : 'opacity-0'"
            >
              {{
                highlightBioNote
                  ? t('home.chaos.olauda.bio_note_title')
                  : t('home.chaos.olauda.note_title')
              }}
            </span>
          </p>
          <p
            class="mt-1 text-sm text-on-ghost-muted"
            :class="[itemTransition, cardsRevealed ? 'opacity-100' : 'opacity-0']"
            :style="bloomActive ? { transitionDelay: '400ms' } : undefined"
          >
            {{
              highlightBioNote
                ? t('home.chaos.olauda.bio_note_meta')
                : t('home.chaos.olauda.note_meta')
            }}
          </p>
        </div>

        <div
          class="mt-4 flex flex-wrap items-center justify-between gap-2"
          :class="[itemTransition, cardsRevealed ? 'opacity-100' : 'opacity-0']"
          :style="bloomActive ? { transitionDelay: '440ms' } : undefined"
        >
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
  </div>
</template>
