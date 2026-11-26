<script setup lang="ts">
import { ArrowDown, ArrowRight, CheckCheck, Plus, SendHorizontal, Wifi } from '@lucide/vue';

export type ChaosStagePhase = 'chat' | 'extracting' | 'morphing' | 'olauda';

const props = defineProps<{
  phase: ChaosStagePhase;
  /** Hides inline morph-source spans once the top-level flying actors take over. */
  hideSources: boolean;
}>();

const emit = defineEmits<{
  switch: [event: MouseEvent];
}>();

const { t } = useI18n();

const TOTAL_MESSAGES = 7;

const visibleCount = ref(0);
const showCta = ref(false);
const unreadCount = ref(0);
const clockText = ref('09:14');
const typingMode = ref<'none' | 'single' | 'many'>('single');
const typingWho = ref('Maja');
const showReactions = ref(false);
const isBuzzing = ref(false);

interface FloatingPing {
  slot: number;
  uid: number;
  sender: string;
  text: string;
  time: string;
  keyId: number;
}

const activePings = ref<FloatingPing[]>([]);
const mobileBanner = ref<{ uid: number; sender: string; text: string } | null>(null);

const timers: ReturnType<typeof setTimeout>[] = [];
let spamInterval: ReturnType<typeof setTimeout> | null = null;
let pingUid = 0;

function schedule(fn: () => void, delayMs: number) {
  const id = setTimeout(fn, delayMs);
  timers.push(id);
  return id;
}

function clearAllTimers() {
  for (const id of timers) clearTimeout(id);
  timers.length = 0;
  if (spamInterval) {
    clearTimeout(spamInterval);
    spamInterval = null;
  }
}

function triggerBuzz() {
  if (props.phase !== 'chat') return;
  isBuzzing.value = false;
  requestAnimationFrame(() => {
    isBuzzing.value = true;
    schedule(() => {
      isBuzzing.value = false;
    }, 240);
  });
}

const spamPool = computed(() => [
  { sender: t('home.chaos.chat.spam.s1_sender'), text: t('home.chaos.chat.spam.s1_text') },
  { sender: t('home.chaos.chat.spam.s2_sender'), text: t('home.chaos.chat.spam.s2_text') },
  { sender: t('home.chaos.chat.spam.s3_sender'), text: t('home.chaos.chat.spam.s3_text') },
  { sender: t('home.chaos.chat.spam.s4_sender'), text: t('home.chaos.chat.spam.s4_text') },
  { sender: t('home.chaos.chat.spam.s5_sender'), text: t('home.chaos.chat.spam.s5_text') },
  { sender: t('home.chaos.chat.spam.s6_sender'), text: t('home.chaos.chat.spam.s6_text') },
  { sender: t('home.chaos.chat.spam.s7_sender'), text: t('home.chaos.chat.spam.s7_text') },
  { sender: t('home.chaos.chat.spam.s8_sender'), text: t('home.chaos.chat.spam.s8_text') },
]);

/** Six staggered peripheral glass slots flanking the phone on desktop. */
const PING_SLOTS: readonly { posClass: string; tilt: string; exitX: number }[] = [
  { posClass: 'top-6 left-2 xl:left-8', tilt: '-2.2deg', exitX: -40 },
  { posClass: 'top-12 right-2 xl:right-8', tilt: '2.1deg', exitX: 40 },
  { posClass: 'top-[38%] left-0 xl:left-4', tilt: '1.6deg', exitX: -48 },
  { posClass: 'top-[41%] right-0 xl:right-4', tilt: '-1.8deg', exitX: 48 },
  { posClass: 'bottom-20 left-3 xl:left-10', tilt: '-1.5deg', exitX: -38 },
  { posClass: 'bottom-18 right-3 xl:right-10', tilt: '1.9deg', exitX: 38 },
];

const extraBelowCount = ref(0);

function startChaosEscalation() {
  let step = 0;

  const pushNext = () => {
    if (props.phase !== 'chat') return;
    const pool = spamPool.value;
    const entry = pool[step % pool.length];
    if (!entry) return;

    const slotIndex = step % PING_SLOTS.length;
    const nextPing: FloatingPing = {
      slot: slotIndex,
      uid: ++pingUid,
      sender: entry.sender,
      text: entry.text,
      time: step > 5 ? '09:18' : '09:17',
      keyId: step % pool.length,
    };

    const nextList = activePings.value.filter((p) => p.slot !== slotIndex);
    nextList.push(nextPing);
    activePings.value = nextList;

    mobileBanner.value = {
      uid: nextPing.uid,
      sender: entry.sender,
      text: entry.text,
    };

    extraBelowCount.value = Math.min(84, extraBelowCount.value + (step < 6 ? 6 : 3));
    unreadCount.value = Math.min(99, unreadCount.value + (step < 6 ? 9 : 4));
    if (step === 6) clockText.value = '09:18';
    if (step % 2 === 0 && step < 12) triggerBuzz();

    step += 1;
    // Accelerates rapidly through the initial burst, then sustains an urgent cadence.
    const nextDelay = step < 6 ? Math.max(260, 580 - step * 60) : 980;
    spamInterval = setTimeout(pushNext, nextDelay);
  };

  spamInterval = setTimeout(pushNext, 180);
}

function startPlayback() {
  clearAllTimers();
  activePings.value = [];
  mobileBanner.value = null;
  extraBelowCount.value = 0;
  showReactions.value = false;
  isBuzzing.value = false;

  if (prefersReducedMotion()) {
    visibleCount.value = TOTAL_MESSAGES;
    unreadCount.value = 47;
    clockText.value = '09:17';
    typingMode.value = 'many';
    showReactions.value = true;
    showCta.value = true;
    return;
  }

  visibleCount.value = 0;
  unreadCount.value = 0;
  clockText.value = '09:14';
  typingMode.value = 'single';
  typingWho.value = 'Maja';
  showCta.value = false;

  // Real-time accelerating message timeline: calm opening -> rapid escalating chaos.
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
    // User's own outgoing reply ("already studied for the bio exam")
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
    showCta.value = true;
  }, 2980);

  schedule(() => {
    visibleCount.value = 7;
    unreadCount.value = 29;
    showReactions.value = true;
    triggerBuzz();
    startChaosEscalation();
  }, 3220);
}

watch(
  () => props.phase,
  (next) => {
    if (next !== 'chat') clearAllTimers();
  },
);

onMounted(startPlayback);
onBeforeUnmount(clearAllTimers);

const unreadBadgeText = computed(() =>
  unreadCount.value >= 99
    ? t('home.chaos.chat.unread_label', { count: '99+' })
    : t('home.chaos.chat.unread_label', { count: unreadCount.value }),
);

/** Subtle atmospheric heat behind the phone as messages accelerate. */
const chaosIntensity = computed(() => {
  if (props.phase !== 'chat') return 0;
  if (visibleCount.value < 5) return 0.15;
  return Math.min(1, 0.35 + activePings.value.length * 0.11);
});

const isExtracting = computed(() => props.phase === 'extracting');
const isExiting = computed(() => props.phase === 'morphing');

const tokenHighlightClass = computed(() => {
  if (props.hideSources) return 'invisible';
  if (isExtracting.value) {
    return 'inline-block rounded-md bg-accent/18 px-1 -mx-0.5 font-semibold text-accent ring-1 ring-accent/50 shadow-[0_0_16px_color-mix(in_oklab,var(--color-accent)_35%,transparent)] transition-all duration-200 scale-[1.04]';
  }
  return 'inline-block font-medium text-on-ghost transition-all duration-200';
});

const noiseFadeClass = computed(() =>
  isExtracting.value
    ? 'opacity-25 blur-[1.2px] transition-all duration-200'
    : 'transition-all duration-200',
);
</script>

<template>
  <div class="relative mx-auto flex w-full flex-col items-center pb-4">
    <!-- Subtle atmospheric backlight behind the phone (no box container) -->
    <div
      class="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[440px] w-[560px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-opacity duration-500"
      :style="{
        opacity: isExiting ? 0 : 0.42 + chaosIntensity * 0.45,
        background:
          chaosIntensity > 0.5
            ? 'radial-gradient(closest-side, color-mix(in oklab, var(--color-danger) 13%, transparent), color-mix(in oklab, var(--color-accent) 7%, transparent) 55%, transparent 100%)'
            : 'radial-gradient(closest-side, color-mix(in oklab, var(--color-accent) 10%, transparent), transparent 72%)',
      }"
      aria-hidden="true"
    />

    <!-- Desktop peripheral push notifications erupting around the phone as chaos peaks -->
    <div class="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
      <div
        v-for="(slotCfg, slotIdx) in PING_SLOTS"
        :key="slotIdx"
        class="absolute w-[248px] xl:w-[272px]"
        :class="slotCfg.posClass"
      >
        <Transition name="ping-pop" mode="out-in">
          <div
            v-if="activePings.find((p) => p.slot === slotIdx)"
            :key="activePings.find((p) => p.slot === slotIdx)!.uid"
            class="rounded-2xl border border-ghost-border bg-surface/90 px-3.5 py-2.5 shadow-card backdrop-blur-md transition-all duration-350 ease-out"
            :style="{
              transform: isExiting
                ? `translate3d(${slotCfg.exitX}px, -10px, 0) scale(0.84) rotate(${slotCfg.tilt})`
                : isExtracting
                  ? `scale(0.95) rotate(${slotCfg.tilt})`
                  : `rotate(${slotCfg.tilt})`,
              opacity: isExiting ? 0 : isExtracting ? 0.25 : 0.96,
              filter: isExiting ? 'blur(8px)' : isExtracting ? 'blur(2px)' : 'none',
            }"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 text-[11px] font-bold text-on-ghost">
                <span class="size-1.5 rounded-full bg-danger" />
                {{ activePings.find((p) => p.slot === slotIdx)!.sender }}
              </span>
              <span class="text-[10px] text-on-ghost-subtle tabular">
                {{ activePings.find((p) => p.slot === slotIdx)!.time }}
              </span>
            </div>
            <p class="mt-0.5 line-clamp-2 text-xs leading-snug text-on-ghost-muted">
              {{ activePings.find((p) => p.slot === slotIdx)!.text }}
            </p>
          </div>
        </Transition>
      </div>
    </div>

    <!-- Sleek studio smartphone frame: deterministic width with iPhone 16 front-face proportions (69.65 × 145.69 mm glass, 393 × 852 pt display, 2.275 mm bezel) -->
    <div
      class="@container/phone relative w-[380px] max-w-full transition-all duration-280 ease-[cubic-bezier(0.4,0,0.2,1)]"
      :class="{ 'chaos-phone-buzz': isBuzzing }"
      :style="{
        opacity: isExiting ? 0 : 1,
        transform: isExiting
          ? 'scale(0.91) translateY(-10px)'
          : isExtracting
            ? 'scale(0.992)'
            : 'scale(1)',
        filter: isExiting ? 'blur(12px)' : 'none',
      }"
    >
      <!-- Black Ceramic Shield bezel (2.275 mm -> 3.27cqw) with concentric outer corner radius (11.385 mm -> 16.35cqw) -->
      <div
        class="flex aspect-[69.65/145.69] w-full flex-col rounded-[16.35cqw] bg-black p-[3.27cqw] shadow-[0_28px_70px_-18px_oklch(0_0_0/34%),0_2px_8px_oklch(0_0_0/12%)] ring-1 ring-white/14 dark:shadow-[0_32px_80px_-14px_oklch(0_0_0/72%)] dark:ring-white/20"
      >
        <!-- Active OLED display (393 × 852 pt, 55 pt corner radius -> 13.08cqw) -->
        <div
          class="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[13.08cqw] bg-surface-subtle ring-1 ring-black/10 dark:ring-white/6"
        >
          <!-- Mobile/tablet top push banner dropping from Dynamic Island during peak chaos -->
          <Transition name="banner-drop" mode="out-in">
            <div
              v-if="mobileBanner && phase === 'chat'"
              :key="mobileBanner.uid"
              class="pointer-events-none absolute top-[12.8cqw] right-3 left-3 z-20 rounded-2xl border border-ghost-border bg-surface px-3 py-2 shadow-menu lg:hidden"
              aria-hidden="true"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-1.5 text-[11px] font-bold text-on-ghost">
                  <span class="size-1.5 rounded-full bg-danger" />
                  {{ mobileBanner.sender }}
                </span>
                <span class="text-[10px] text-on-ghost-subtle">{{
                  t('home.chaos.chat.group_name')
                }}</span>
              </div>
              <p class="mt-0.5 truncate text-[11px] text-on-ghost-muted">
                {{ mobileBanner.text }}
              </p>
            </div>
          </Transition>

          <!-- Status bar + Dynamic Island (126 × 37 pt pill, 11 pt top inset -> 29.97 × 8.8cqw, 2.62cqw top) -->
          <div
            class="relative grid shrink-0 grid-cols-[1fr_auto_1fr] items-center bg-surface/92 px-[3cqw] pt-[2.62cqw] pb-[1.43cqw] backdrop-blur-md"
            :class="noiseFadeClass"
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
            :class="noiseFadeClass"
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
                  {{ t('home.chaos.chat.group_name') }}
                </p>
                <p
                  class="mt-0.5 truncate text-[10.5px] leading-tight transition-colors"
                  :class="
                    typingMode !== 'none' ? 'font-medium text-accent' : 'text-on-ghost-subtle'
                  "
                >
                  <template v-if="typingMode === 'many'">
                    {{ t('home.chaos.chat.typing_many') }}
                  </template>
                  <template v-else-if="typingMode === 'single'">
                    {{ t('home.chaos.chat.typing_single', { name: typingWho }) }}
                  </template>
                  <template v-else>
                    {{ t('home.chaos.chat.members_meta') }}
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
            <div class="mb-0.5 flex justify-center" :class="noiseFadeClass">
              <span
                class="rounded-full bg-surface/85 px-2.5 py-0.5 text-[10px] font-medium text-on-ghost-subtle shadow-xs ring-1 ring-ghost-border"
              >
                {{ t('home.chaos.chat.today_pill') }}
              </span>
            </div>

            <!-- Message 1: Maja -> Math + B204 -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 1" class="flex justify-start">
                <div
                  class="max-w-[88%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3" :class="noiseFadeClass">
                    <span
                      class="text-[10px] font-semibold text-[oklch(0.58_0.16_62)] @[372px]/phone:text-[10.5px] dark:text-[oklch(0.78_0.14_72)]"
                    >
                      Maja
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:14</span>
                  </div>
                  <i18n-t keypath="home.chaos.chat.m1" tag="p" class="mt-0.5">
                    <template #math>
                      <span data-morph-src="math" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.math') }}
                      </span>
                    </template>
                    <template #room>
                      <span data-morph-src="room" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.room') }}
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
                  <div class="flex items-baseline justify-between gap-3" :class="noiseFadeClass">
                    <span
                      class="text-[10px] font-semibold text-success @[372px]/phone:text-[10.5px]"
                    >
                      +49 176 ··· 42
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:15</span>
                  </div>
                  <i18n-t keypath="home.chaos.chat.m2" tag="p" class="mt-0.5">
                    <template #homework>
                      <span data-morph-src="homework" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.homework') }}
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
                  <div class="flex items-baseline justify-between gap-3" :class="noiseFadeClass">
                    <span
                      class="text-[10px] font-semibold text-[oklch(0.54_0.19_295)] @[372px]/phone:text-[10.5px] dark:text-[oklch(0.76_0.15_295)]"
                    >
                      Lina
                    </span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:16</span>
                  </div>
                  <i18n-t keypath="home.chaos.chat.m3" tag="p" class="mt-0.5">
                    <template #examTitle>
                      <span data-morph-src="examTitle" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.examTitle') }}
                      </span>
                    </template>
                    <template #examDate>
                      <span data-morph-src="examDate" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.examDate') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 4: YOU (outgoing cobalt bubble) -> Morphs into checked Exam BaseCheckbox! -->
            <Transition name="msg-in-right">
              <div v-if="visibleCount >= 4" class="flex justify-end">
                <div
                  data-morph-src="examCheck"
                  :data-morph-text="t('home.chaos.chat.m4')"
                  class="inline-flex max-w-[86%] items-end gap-2 rounded-[1.05rem] rounded-br-[0.28rem] bg-accent px-2.5 py-1 text-[10.5px] leading-snug font-medium text-on-accent shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                  :class="
                    hideSources
                      ? 'invisible opacity-0'
                      : [
                          'transition-[transform,box-shadow] duration-200',
                          isExtracting
                            ? 'scale-[1.04] ring-2 ring-accent/45 shadow-[0_0_24px_color-mix(in_oklab,var(--color-accent)_48%,transparent)]'
                            : '',
                        ]
                  "
                >
                  <span>{{ t('home.chaos.chat.m4') }}</span>
                  <span
                    class="inline-flex shrink-0 items-center gap-0.5 text-[9.5px] text-on-accent/80 tabular"
                  >
                    09:16
                    <CheckCheck :size="11" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Transition>

            <!-- Message 5: Ben -> Blurry crooked whiteboard snapshot + Physics + Optics Refraction -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 5" class="flex justify-start">
                <div
                  class="max-w-[90%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface p-1.5 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:p-2 @[372px]/phone:text-[12.5px]"
                >
                  <div
                    class="flex items-baseline justify-between gap-3 px-1"
                    :class="noiseFadeClass"
                  >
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
                      data-morph-src="boardPhoto"
                      class="relative h-[40px] w-[106px] overflow-hidden rounded-lg border border-black/15 bg-[oklch(0.93_0.012_85)] p-1.5 shadow-inner @[372px]/phone:h-[52px] @[372px]/phone:w-[132px]"
                      :class="
                        hideSources
                          ? 'invisible opacity-0'
                          : [
                              'transition-[transform,box-shadow] duration-200',
                              isExtracting
                                ? 'scale-[1.06] ring-2 ring-accent/60 shadow-[0_0_18px_color-mix(in_oklab,var(--color-accent)_36%,transparent)]'
                                : '',
                            ]
                      "
                      :style="{
                        transform: isExtracting ? 'rotate(0deg) scale(1.06)' : 'rotate(-2.4deg)',
                      }"
                    >
                      <div class="h-full w-full blur-[1.1px] contrast-95">
                        <HomeChaosOrderOpticsSvg variant="photo" />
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

                  <i18n-t keypath="home.chaos.chat.m5" tag="p" class="mt-1.5 px-1">
                    <template #physics>
                      <span data-morph-src="physics" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.physics') }}
                      </span>
                    </template>
                    <template #noteTitle>
                      <span data-morph-src="noteTitle" :class="tokenHighlightClass">
                        {{ t('home.chaos.chat.tokens.noteTitle') }}
                      </span>
                    </template>
                  </i18n-t>
                </div>
              </div>
            </Transition>

            <!-- Message 6: Pure noise -->
            <Transition name="msg-in-left">
              <div v-if="visibleCount >= 6" class="flex justify-start" :class="noiseFadeClass">
                <div
                  class="max-w-[82%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-ghost-border bg-surface/85 px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost-muted shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="text-[10px] font-semibold text-on-ghost-subtle"
                      >+49 151 ··· 88</span
                    >
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:17</span>
                  </div>
                  <p class="mt-0.5">{{ t('home.chaos.chat.m6') }}</p>
                </div>
              </div>
            </Transition>

            <!-- Message 7: Escalating panic + chaotic reactions -->
            <Transition name="msg-in-left">
              <div
                v-if="visibleCount >= 7"
                class="flex flex-col items-start"
                :class="noiseFadeClass"
              >
                <div
                  class="max-w-[90%] rounded-[1.05rem] rounded-bl-[0.28rem] border border-danger/25 bg-surface px-2.5 py-1 text-[10.5px] leading-snug text-on-ghost shadow-xs @[372px]/phone:px-3 @[372px]/phone:py-1.5 @[372px]/phone:text-[12.5px]"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="text-[10.5px] font-semibold text-danger">Jonas</span>
                    <span class="text-[9.5px] text-on-ghost-subtle tabular">09:17</span>
                  </div>
                  <p class="mt-0.5 font-medium">{{ t('home.chaos.chat.m7') }}</p>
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
                <span class="chaos-typing-dot size-1.5 rounded-full bg-on-ghost-subtle" />
                <span
                  class="chaos-typing-dot size-1.5 rounded-full bg-on-ghost-subtle"
                  style="animation-delay: 150ms"
                />
                <span
                  class="chaos-typing-dot size-1.5 rounded-full bg-on-ghost-subtle"
                  style="animation-delay: 300ms"
                />
              </div>
            </div>
            <!-- Live "N new messages" pill piling up at the bottom of the feed during peak chaos -->
            <Transition name="badge-bump">
              <div
                v-if="extraBelowCount > 0 && phase === 'chat'"
                class="pointer-events-none absolute right-3 bottom-2 z-10 inline-flex items-center gap-1 rounded-full border border-danger/25 bg-surface/95 px-2.5 py-1 text-[10.5px] font-semibold text-danger shadow-card backdrop-blur-sm tabular"
                aria-hidden="true"
              >
                <ArrowDown :size="11" :stroke-width="2.5" />
                <span>{{ t('home.chaos.chat.more_below', { count: extraBelowCount }) }}</span>
              </div>
            </Transition>
          </div>

          <!-- Realistic Messenger Composer Footer -->
          <div
            class="flex shrink-0 items-center gap-2 border-t border-ghost-border bg-surface/92 px-3 py-1.5 backdrop-blur-md @[372px]/phone:py-2"
            :class="noiseFadeClass"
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
              {{ t('home.chaos.chat.input_placeholder') }}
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
            :class="noiseFadeClass"
            aria-hidden="true"
          >
            <span class="h-[1.19cqw] w-[31.87cqw] rounded-full bg-on-ghost/18" />
          </div>
        </div>
      </div>
    </div>

    <!-- Eye-catching, studio-grade CTA pill overlapping the phone's lower chin -->
    <div class="relative z-20 -mt-6 flex min-h-14 items-center justify-center">
      <Transition name="cta-spring">
        <button
          v-if="showCta && phase === 'chat'"
          type="button"
          class="group relative inline-flex cursor-pointer items-center justify-center rounded-full p-[2px] shadow-[0_18px_46px_-8px_color-mix(in_oklab,var(--color-accent)_50%,transparent),0_8px_20px_-6px_rgba(0,0,0,0.3)] transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          @click="emit('switch', $event)"
        >
          <!-- Animated rotating luminous cobalt border -->
          <span
            class="chaos-cta-orbit pointer-events-none absolute inset-0 rounded-full"
            aria-hidden="true"
          />
          <!-- Soft ambient halo behind CTA -->
          <span
            class="pointer-events-none absolute -inset-2 -z-10 rounded-full bg-accent/25 opacity-75 blur-xl transition-opacity duration-300 group-hover:opacity-100"
            aria-hidden="true"
          />

          <!-- Inner obsidian pill -->
          <span
            class="relative flex h-12 items-center gap-2.5 overflow-hidden rounded-full bg-action px-6 text-[15px] font-semibold tracking-[-0.01em] text-on-action ring-1 ring-white/15"
          >
            <!-- Periodic metallic sheen sweep -->
            <span
              class="chaos-cta-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-linear-to-r from-transparent via-white/25 to-transparent dark:via-black/15"
              aria-hidden="true"
            />
            <BrandLogo class="size-4.5 shrink-0 text-on-action" />
            <span>{{ t('home.chaos.cta') }}</span>
            <ArrowRight
              :size="16"
              class="shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1"
              aria-hidden="true"
            />
          </span>
        </button>
      </Transition>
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

.ping-pop-enter-active {
  transition:
    opacity 260ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 420ms var(--ease-spring),
    filter 260ms ease-out;
}
.ping-pop-leave-active {
  transition:
    opacity 160ms ease-out,
    transform 160ms ease-out;
}
.ping-pop-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.9);
  filter: blur(4px);
}
.ping-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.95);
}

.banner-drop-enter-active {
  transition:
    opacity 240ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 380ms var(--ease-spring);
}
.banner-drop-leave-active {
  transition:
    opacity 160ms ease-out,
    transform 160ms ease-out;
}
.banner-drop-enter-from {
  opacity: 0;
  transform: translateY(-16px) scale(0.94);
}
.banner-drop-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.96);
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

.cta-spring-enter-active {
  transition:
    opacity 380ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 620ms var(--ease-spring),
    filter 380ms cubic-bezier(0.16, 1, 0.3, 1);
}
.cta-spring-leave-active {
  transition:
    opacity 180ms ease-out,
    transform 200ms ease-out;
}
.cta-spring-enter-from {
  opacity: 0;
  transform: translateY(18px) scale(0.86);
  filter: blur(6px);
}
.cta-spring-leave-to {
  opacity: 0;
  transform: scale(0.9);
}
</style>
