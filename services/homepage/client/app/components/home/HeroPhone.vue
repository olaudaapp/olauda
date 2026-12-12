<script setup lang="ts">
import { ArrowDown, CheckCheck, Plus, SendHorizontal, Wifi } from '@lucide/vue';

const { t } = useI18n();

const TOTAL_MESSAGES = 7;
const MAX_UNREAD = 99;
const MAX_BELOW = 84;

const visibleCount = ref(0);
const unreadCount = ref(0);
const extraBelowCount = ref(0);
const clockText = ref('09:14');
const typingMode = ref<'none' | 'single' | 'many'>('single');
const typingWho = ref('Maja');
const showReactions = ref(false);

const timers: ReturnType<typeof setTimeout>[] = [];

function schedule(fn: () => void, delayMs: number) {
  timers.push(setTimeout(fn, delayMs));
}

function clearAllTimers() {
  for (const id of timers) clearTimeout(id);
  timers.length = 0;
}

/** Once every message is in, the counters keep climbing until they top out. */
function startUnreadEscalation() {
  let step = 0;

  const pushNext = () => {
    extraBelowCount.value = Math.min(MAX_BELOW, extraBelowCount.value + (step < 6 ? 6 : 3));
    unreadCount.value = Math.min(MAX_UNREAD, unreadCount.value + (step < 6 ? 9 : 4));
    if (step === 6) clockText.value = '09:18';

    step += 1;
    if (unreadCount.value >= MAX_UNREAD) return;
    // Accelerates through the initial burst, then keeps an urgent cadence.
    schedule(pushNext, step < 6 ? Math.max(260, 580 - step * 60) : 980);
  };

  schedule(pushNext, 180);
}

function startPlayback() {
  clearAllTimers();
  extraBelowCount.value = 0;
  showReactions.value = false;

  if (prefersReducedMotion()) {
    visibleCount.value = TOTAL_MESSAGES;
    unreadCount.value = 47;
    clockText.value = '09:17';
    typingMode.value = 'many';
    showReactions.value = true;
    return;
  }

  visibleCount.value = 0;
  unreadCount.value = 0;
  clockText.value = '09:14';
  typingMode.value = 'single';
  typingWho.value = 'Maja';

  // Calm opening, then the chat speeds up.
  schedule(() => {
    visibleCount.value = 1;
    unreadCount.value = 1;
    typingWho.value = '+49 176 ··· 42';
  }, 460);

  schedule(() => {
    visibleCount.value = 2;
    unreadCount.value = 3;
    clockText.value = '09:15';
    typingWho.value = 'Lina';
  }, 1180);

  schedule(() => {
    visibleCount.value = 3;
    unreadCount.value = 6;
    clockText.value = '09:16';
    typingMode.value = 'none';
  }, 1780);

  schedule(() => {
    // The user's own outgoing reply.
    visibleCount.value = 4;
    typingMode.value = 'single';
    typingWho.value = 'Ben';
  }, 2260);

  schedule(() => {
    visibleCount.value = 5;
    unreadCount.value = 11;
    clockText.value = '09:17';
    typingMode.value = 'many';
  }, 2680);

  schedule(() => {
    visibleCount.value = 6;
    unreadCount.value = 18;
  }, 2980);

  schedule(() => {
    visibleCount.value = 7;
    unreadCount.value = 29;
    showReactions.value = true;
    startUnreadEscalation();
  }, 3220);
}

onMounted(startPlayback);
onBeforeUnmount(clearAllTimers);

const unreadBadgeText = computed(() =>
  t('home.hero.chat.unread_label', {
    count: unreadCount.value >= MAX_UNREAD ? `${MAX_UNREAD}+` : unreadCount.value,
  }),
);

/** The backlight behind the phone warms up as unread messages pile up. */
const chaosIntensity = computed(() => {
  if (visibleCount.value < 5) return 0.15;
  return Math.min(1, 0.35 + (unreadCount.value / MAX_UNREAD) * 0.65);
});
</script>

<template>
  <div class="relative mx-auto flex w-full flex-col items-center">
    <!-- Subtle atmospheric backlight behind the phone (no box container) -->
    <div
      class="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[440px] w-[560px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-opacity duration-500"
      :style="{
        opacity: 0.42 + chaosIntensity * 0.45,
        background:
          chaosIntensity > 0.5
            ? 'radial-gradient(closest-side, color-mix(in oklab, var(--color-danger) 13%, transparent), color-mix(in oklab, var(--color-accent) 7%, transparent) 55%, transparent 100%)'
            : 'radial-gradient(closest-side, color-mix(in oklab, var(--color-accent) 10%, transparent), transparent 72%)',
      }"
      aria-hidden="true"
    />

    <!-- Sleek studio smartphone frame: deterministic width with iPhone 16 front-face proportions (69.65 × 145.69 mm glass, 393 × 852 pt display, 2.275 mm bezel) -->
    <div class="@container/phone relative w-[380px] max-w-full lg:w-[340px]">
      <!-- Black Ceramic Shield bezel (2.275 mm -> 3.27cqw) with concentric outer corner radius (11.385 mm -> 16.35cqw) -->
      <div
        class="flex aspect-[69.65/145.69] w-full flex-col rounded-[16.35cqw] bg-black p-[3.27cqw] shadow-[0_28px_70px_-18px_oklch(0_0_0/34%),0_2px_8px_oklch(0_0_0/12%)] ring-1 ring-white/14 dark:shadow-[0_32px_80px_-14px_oklch(0_0_0/72%)] dark:ring-white/20"
      >
        <!-- Active OLED display (393 × 852 pt, 55 pt corner radius -> 13.08cqw) -->
        <div
          class="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[13.08cqw] bg-surface-subtle ring-1 ring-black/10 dark:ring-white/6"
        >
          <!-- Status bar + Dynamic Island (126 × 37 pt pill, 11 pt top inset -> 29.97 × 8.8cqw, 2.62cqw top) -->
          <div
            class="relative grid shrink-0 grid-cols-[1fr_auto_1fr] items-center bg-surface/92 px-[3cqw] pt-[2.62cqw] pb-[1.43cqw] backdrop-blur-md"
          >
            <span
              class="justify-self-center text-[length:3.4cqw] font-semibold tracking-tight text-on-ghost tabular"
            >
              {{ clockText }}
            </span>

            <span class="h-[8.8cqw] w-[29.97cqw] rounded-full bg-black" aria-hidden="true" />

            <div
              class="flex items-center justify-self-center gap-[1.35cqw] text-on-ghost"
              aria-hidden="true"
            >
              <!-- Signal bars -->
              <svg viewBox="0 0 14 10" class="h-[2.45cqw] w-[3.5cqw] fill-current">
                <rect x="0" y="6.5" width="2.2" height="3.5" rx="0.6" />
                <rect x="3.4" y="4.5" width="2.2" height="5.5" rx="0.6" />
                <rect x="6.8" y="2.3" width="2.2" height="7.7" rx="0.6" />
                <rect x="10.2" y="0" width="2.2" height="10" rx="0.6" />
              </svg>
              <Wifi class="size-[2.85cqw]" :stroke-width="2.4" />
              <!-- Battery -->
              <span
                class="inline-flex h-[2.55cqw] w-[4.9cqw] items-center rounded-[0.75cqw] border border-current p-[0.35cqw]"
              >
                <span class="h-full w-[72%] rounded-[0.25cqw] bg-current" />
              </span>
            </div>
          </div>

          <!-- Frosted Messenger Header -->
          <div
            class="flex shrink-0 items-center justify-between border-b border-ghost-border bg-surface/92 px-3.5 py-1.5 backdrop-blur-md @[372px]/phone:px-4 @[372px]/phone:py-2.5"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <!-- Placeholder group photo: CC0, "Group Photograph of Students Celebrating
                   International Peace Day at GSU 2026" by Umar Parouq, Wikimedia Commons -->
              <img
                src="/images/chat-group.jpg"
                alt=""
                width="34"
                height="34"
                class="size-8.5 shrink-0 rounded-full bg-surface-raised object-cover ring-1 ring-ghost-border"
              />
              <div class="min-w-0">
                <p class="truncate text-[13px] leading-tight font-bold text-on-ghost">
                  {{ t('home.hero.chat.group_name') }}
                </p>
                <p
                  class="mt-0.5 truncate text-[10.5px] leading-tight transition-colors"
                  :class="
                    typingMode !== 'none' ? 'font-medium text-accent' : 'text-on-ghost-subtle'
                  "
                >
                  <template v-if="typingMode === 'many'">
                    {{ t('home.hero.chat.typing_many') }}
                  </template>
                  <template v-else-if="typingMode === 'single'">
                    {{ t('home.hero.chat.typing_single', { name: typingWho }) }}
                  </template>
                  <template v-else>
                    {{ t('home.hero.chat.members_meta') }}
                  </template>
                </p>
              </div>
            </div>

            <Transition name="badge-bump" mode="out-in">
              <span
                v-if="unreadCount > 0"
                :key="unreadBadgeText"
                class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular transition-colors"
                :class="
                  unreadCount >= 20
                    ? 'bg-danger text-white shadow-[0_2px_10px_color-mix(in_oklab,var(--color-danger)_38%,transparent)]'
                    : 'bg-danger-soft text-danger'
                "
              >
                {{ unreadBadgeText }}
              </span>
            </Transition>
          </div>

          <!-- Chat Feed Viewport -->
          <div
            class="relative flex min-h-0 flex-1 flex-col justify-start gap-1 overflow-hidden px-2.5 pt-1.5 pb-4 @[372px]/phone:gap-1.5 @[372px]/phone:px-3 @[372px]/phone:pt-2 @[372px]/phone:pb-8"
            :style="{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--color-on-ghost) 5%, transparent) 1px, transparent 0)',
              backgroundSize: '18px 18px',
            }"
          >
            <!-- Day pill -->
            <div class="mb-0.5 flex justify-center">
              <span
                class="rounded-full bg-surface/85 px-2.5 py-0.5 text-[10px] font-medium text-on-ghost-subtle shadow-xs ring-1 ring-ghost-border"
              >
                {{ t('home.hero.chat.today_pill') }}
              </span>
            </div>

            <!-- Message 1: Maja -> Math + B204 -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 1" class="flex justify-start">
                <div
                  class="max-w-[88%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span
                      class="text-[10px] font-semibold text-[oklch(0.58_0.16_62)] @[372px]/phone:text-[10.5px] dark:text-[oklch(0.78_0.14_72)]"
                    >
                      Maja
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:14</span>
                  </div>
                  <i18n-t keypath="home.hero.chat.m1" tag="p" class="mt-0.5">
                    <template #math>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.math') }}
                      </span>
                    </template>
                    <template #room>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.room') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 2: +49 176 -> Worksheet p. 42, 1–4 -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 2" class="flex justify-start">
                <div
                  class="max-w-[88%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span
                      class="text-[10px] font-semibold text-success @[372px]/phone:text-[10.5px]"
                    >
                      +49 176 ··· 42
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:15</span>
                  </div>
                  <i18n-t keypath="home.hero.chat.m2" tag="p" class="mt-0.5">
                    <template #homework>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.homework') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 3: Lina -> Genetics & Meiosis + Thu, Period 1–2 -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 3" class="flex justify-start">
                <div
                  class="max-w-[90%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span
                      class="text-[10px] font-semibold text-[oklch(0.54_0.19_295)] @[372px]/phone:text-[10.5px] dark:text-[oklch(0.76_0.15_295)]"
                    >
                      Lina
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:16</span>
                  </div>
                  <i18n-t keypath="home.hero.chat.m3" tag="p" class="mt-0.5">
                    <template #examTitle>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.examTitle') }}
                      </span>
                    </template>
                    <template #examDate>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.examDate') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 4: the user's own outgoing reply -->
            <Transition name="msg-in-right">
              <div v-if="visibleCount >= 4" class="flex justify-end">
                <div
                  class="inline-flex max-w-[86%] items-end gap-2 rounded-[1.05rem] rounded-br-[0.28rem] bg-accent px-2.5 py-1 text-[10.5px] leading-snug font-medium text-on-accent shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <span>{{ t('home.hero.chat.m4') }}</span>
                  <span
                    class="inline-flex shrink-0 items-center gap-0.5 text-[9.5px] text-on-accent/80 tabular"
                  >
                    09:16
                    <CheckCheck :size="11" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Transition>

            <!-- Message 5: Ben with a blurry, crooked photo of the whiteboard -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 5" class="flex justify-start">
                <div
                  class="max-w-[90%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface p-1.5 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:p-2 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3 px-1">
                    <span
                      class="text-[10px] font-semibold text-accent @[372px]/phone:text-[10.5px]"
                    >
                      Ben
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:17</span>
                  </div>

                  <!-- Crooked, slightly blurry phone snapshot of the classroom whiteboard -->
                  <div class="mt-1 px-0.5">
                    <div
                      class="relative h-[40px] w-[106px] -rotate-[2.4deg] overflow-hidden rounded-lg border border-black/15 bg-[oklch(0.93_0.012_85)] p-1.5 shadow-inner @[372px]/phone:h-[52px] @[372px]/phone:w-[132px]"
                    >
                      <div class="h-full w-full blur-[1.1px] contrast-95">
                        <HomeHeroPhoneBoardPhoto />
                      </div>
                      <!-- Subtle camera glare across classroom whiteboard -->
                      <span
                        class="pointer-events-none absolute inset-0 bg-linear-to-tr from-black/8 via-transparent to-white/35"
                        aria-hidden="true"
                      />
                      <span
                        class="pointer-events-none absolute right-1 bottom-0.5 rounded bg-black/55 px-1 py-px text-[8px] font-medium text-white/95 tabular"
                      >
                        IMG_4821.jpg
                      </span>
                    </div>
                  </div>

                  <i18n-t keypath="home.hero.chat.m5" tag="p" class="mt-1.5 px-1">
                    <template #physics>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.physics') }}
                      </span>
                    </template>
                    <template #noteTitle>
                      <span class="font-medium text-on-ghost">
                        {{ t('home.hero.chat.tokens.noteTitle') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 6: Pure noise -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 6" class="flex justify-start">
                <div
                  class="max-w-[82%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface/85 px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost-muted shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="text-[10px] font-semibold text-on-ghost-subtle"
                      >+49 151 ··· 88</span
                    >
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:17</span>
                  </div>
                  <p class="mt-0.5">{{ t('home.hero.chat.m6') }}</p>
                </div>
              </div>
            </Transition>

            <!-- Message 7: Escalating panic + chaotic reactions -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 7" class="flex flex-col items-start">
                <div
                  class="max-w-[90%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-danger/25 bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="text-[10.5px] font-semibold text-danger">Jonas</span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:17</span>
                  </div>
                  <p class="mt-0.5 font-medium">{{ t('home.hero.chat.m7') }}</p>
                </div>

                <div
                  v-if="showReactions"
                  class="-mt-1.5 ml-3 flex items-center gap-1"
                  aria-hidden="true"
                >
                  <span
                    class="rounded-full border border-ghost-border bg-surface px-1.5 py-px text-[10px] font-semibold text-on-ghost-muted shadow-xs tabular"
                  >
                    ?? 4
                  </span>
                  <span
                    class="rounded-full border border-ghost-border bg-surface px-1.5 py-px text-[10px] font-semibold text-on-ghost-muted shadow-xs tabular"
                  >
                    💀 9
                  </span>
                </div>
              </div>
            </Transition>

            <!-- Live Typing Bubble anchored near bottom of feed -->
            <div
              v-if="typingMode !== 'none' && visibleCount < TOTAL_MESSAGES"
              class="mt-0.5 flex justify-start"
              aria-hidden="true"
            >
              <div
                class="inline-flex items-center gap-1 rounded-full border border-ghost-border bg-surface px-3 py-2 shadow-xs"
              >
                <span class="chat-typing-dot size-1.5 rounded-full bg-on-ghost-subtle" />
                <span
                  class="chat-typing-dot size-1.5 rounded-full bg-on-ghost-subtle"
                  style="animation-delay: 150ms"
                />
                <span
                  class="chat-typing-dot size-1.5 rounded-full bg-on-ghost-subtle"
                  style="animation-delay: 300ms"
                />
              </div>
            </div>
            <!-- Live "N new messages" pill piling up at the bottom of the feed during peak chaos -->
            <Transition name="badge-bump">
              <div
                v-if="extraBelowCount > 0"
                class="pointer-events-none absolute right-3 bottom-2 z-10 inline-flex items-center gap-1 rounded-full border border-danger/25 bg-surface/95 px-2.5 py-1 text-[10.5px] font-semibold text-danger shadow-card backdrop-blur-sm tabular"
                aria-hidden="true"
              >
                <ArrowDown :size="11" :stroke-width="2.5" />
                <span>{{ t('home.hero.chat.more_below', { count: extraBelowCount }) }}</span>
              </div>
            </Transition>
          </div>

          <!-- Realistic Messenger Composer Footer -->
          <div
            class="flex shrink-0 items-center gap-2 border-t border-ghost-border bg-surface/92 px-3 py-1.5 backdrop-blur-md @[372px]/phone:py-2"
            aria-hidden="true"
          >
            <span
              class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-raised text-on-ghost-muted"
            >
              <Plus :size="14" />
            </span>
            <span
              class="flex h-7.5 flex-1 items-center rounded-full border border-ghost-border bg-surface-subtle px-3 text-[11.5px] text-on-ghost-subtle"
            >
              {{ t('home.hero.chat.input_placeholder') }}
            </span>
            <span
              class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"
            >
              <SendHorizontal :size="13" />
            </span>
          </div>

          <!-- Home indicator bar (134 × 5 pt, 8 pt bottom inset -> 31.87 × 1.19cqw, 1.9cqw bottom) -->
          <div
            class="flex shrink-0 justify-center bg-surface/92 pt-[1.43cqw] pb-[1.9cqw]"
            aria-hidden="true"
          >
            <span class="h-[1.19cqw] w-[31.87cqw] rounded-full bg-on-ghost/18" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.msg-in-left-enter-active {
  transform-origin: bottom left;
  transition:
    opacity 240ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 360ms var(--ease-spring);
}
.msg-in-left-enter-from {
  opacity: 0;
  transform: translate3d(-6px, 12px, 0) scale(0.92);
}

.msg-in-right-enter-active {
  transform-origin: bottom right;
  transition:
    opacity 240ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 360ms var(--ease-spring);
}
.msg-in-right-enter-from {
  opacity: 0;
  transform: translate3d(6px, 12px, 0) scale(0.92);
}

.badge-bump-enter-active {
  transition:
    transform 240ms var(--ease-spring),
    opacity 120ms ease-out;
}
.badge-bump-enter-from {
  opacity: 0.6;
  transform: scale(1.22);
}
</style>
