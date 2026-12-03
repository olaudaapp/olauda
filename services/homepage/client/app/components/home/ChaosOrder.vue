<script setup lang="ts">
import { RotateCcw } from '@lucide/vue';
import type { ChaosStagePhase } from './ChaosOrderPhone.vue';
import type { MorphActorId, MorphActorSnapshot, Point2D } from '~/utils/chaosMorph';
import { MORPH_TOTAL_MS, measureMorphSnapshots } from '~/utils/chaosMorph';

// Act 2 and the morph overlay stay off the initial bundle and prefetch once
// the browser is idle so clicking the CTA stays instant.
const loadOlauda = () => import('./ChaosOrderOlauda.vue');
const loadMorphLayer = () => import('./ChaosOrderMorphLayer.vue');
const HomeChaosOrderOlauda = defineAsyncComponent(loadOlauda);
const HomeChaosOrderMorphLayer = defineAsyncComponent(loadMorphLayer);

let act2Prefetch: Promise<unknown> | null = null;
function prefetchAct2() {
  act2Prefetch ??= Promise.all([loadOlauda(), loadMorphLayer()]).catch(() => {
    act2Prefetch = null;
  });
  return act2Prefetch;
}

onMounted(() => {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(() => void prefetchAct2(), { timeout: 2500 });
    onBeforeUnmount(() => window.cancelIdleCallback(handle));
  } else {
    const handle = window.setTimeout(() => void prefetchAct2(), 1200);
    onBeforeUnmount(() => window.clearTimeout(handle));
  }
});

const { t, locale } = useI18n();

const stageRef = ref<HTMLElement | null>(null);
const olaudaMeasureRef = ref<HTMLElement | null>(null);

const phase = ref<ChaosStagePhase>('chat');
const playbackKey = ref(0);
const isMeasuring = ref(false);

const snapshots = ref<MorphActorSnapshot[]>([]);
const elapsedMs = ref(0);
const waveOrigin = ref<Point2D>({ x: 0, y: 0 });
const landedActors = reactive(new Set<MorphActorId>());

const examDone = ref(false);
const examImpact = ref(false);
const roomStrikeActive = ref(false);
const opticsRayActive = ref(false);
const showReplay = ref(false);

let rafId: number | null = null;
let extractTimer: ReturnType<typeof setTimeout> | null = null;
let heightAnim: Animation | null = null;

function stopMorphLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (extractTimer !== null) {
    clearTimeout(extractTimer);
    extractTimer = null;
  }
  if (heightAnim) {
    heightAnim.cancel();
    heightAnim = null;
  }
  if (stageRef.value) {
    stageRef.value.style.height = '';
  }
}

function finishToOlauda() {
  stopMorphLoop();
  phase.value = 'olauda';
  isMeasuring.value = false;
  snapshots.value = [];
  examDone.value = true;
  roomStrikeActive.value = true;
  opticsRayActive.value = true;
  showReplay.value = true;
}

async function handleSwitchToOlauda(event: MouseEvent) {
  if (phase.value !== 'chat') return;

  if (prefersReducedMotion()) {
    finishToOlauda();
    return;
  }

  const stageEl = stageRef.value;
  if (!stageEl) {
    finishToOlauda();
    return;
  }

  // Record exact CTA click origin relative to stage for the expanding radial wave.
  const stageRect = stageEl.getBoundingClientRect();
  waveOrigin.value = {
    x: event.clientX ? event.clientX - stageRect.left : stageRect.width * 0.5,
    y: event.clientY ? event.clientY - stageRect.top : stageRect.height - 32,
  };

  const startHeight = stageEl.offsetHeight;

  // Reset landing cues before morph starts
  landedActors.clear();
  examDone.value = false;
  examImpact.value = false;
  roomStrikeActive.value = false;
  opticsRayActive.value = false;
  showReplay.value = false;

  // Beat 1: Extraction spotlight (~210ms) while Olauda mounts invisibly for exact measurement.
  await prefetchAct2();
  if (phase.value !== 'chat') return;
  phase.value = 'extracting';
  isMeasuring.value = true;

  await nextTick();

  // Measure right at the end of the extraction beat so highlighted rects & colors hand off seamlessly.
  extractTimer = setTimeout(() => {
    extractTimer = null;
    if (phase.value !== 'extracting' || !stageRef.value) return;

    const measured = measureMorphSnapshots(stageRef.value);
    const endHeight = olaudaMeasureRef.value?.offsetHeight ?? startHeight;

    snapshots.value = measured;
    elapsedMs.value = 0;
    isMeasuring.value = false;
    phase.value = 'morphing';

    // Smoothly morph the stage height so the sections below glide without a jump.
    if (Math.abs(startHeight - endHeight) > 4) {
      heightAnim = stageRef.value.animate(
        [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
        {
          duration: 880,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      );
      heightAnim.onfinish = () => {
        if (stageRef.value) stageRef.value.style.height = '';
        heightAnim?.cancel();
        heightAnim = null;
      };
    }

    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = now - t0;
      elapsedMs.value = elapsed;

      for (const s of snapshots.value) {
        if (landedActors.has(s.id)) continue;
        const rawT = (elapsed - s.delayMs) / s.durationMs;

        // Trigger signature micro-delights right as key actors touch down.
        if (s.id === 'examCheck' && rawT >= 0.94) {
          landedActors.add(s.id);
          examDone.value = true;
          examImpact.value = true;
          setTimeout(() => {
            examImpact.value = false;
          }, 620);
        } else if (s.id === 'room' && rawT >= 0.94) {
          landedActors.add(s.id);
          roomStrikeActive.value = true;
        } else if (s.id === 'boardPhoto' && rawT >= 0.93) {
          landedActors.add(s.id);
          opticsRayActive.value = true;
        } else if (rawT >= 0.97) {
          landedActors.add(s.id);
        }
      }

      if (elapsed >= MORPH_TOTAL_MS) {
        finishToOlauda();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  }, 190);
}

function replayAnimation() {
  stopMorphLoop();
  landedActors.clear();
  snapshots.value = [];
  examDone.value = false;
  examImpact.value = false;
  roomStrikeActive.value = false;
  opticsRayActive.value = false;
  showReplay.value = false;
  isMeasuring.value = false;
  phase.value = 'chat';
  playbackKey.value += 1;
}

// Cancel any in-flight coordinate animation cleanly on viewport resize or locale change.
useEventListener('resize', () => {
  if (phase.value === 'extracting' || phase.value === 'morphing') {
    finishToOlauda();
  }
});

watch(locale, () => {
  if (phase.value === 'extracting' || phase.value === 'morphing') {
    finishToOlauda();
  }
});

onBeforeUnmount(stopMorphLoop);
</script>

<template>
  <div ref="stageRef" class="relative w-full">
    <!-- Act 1: Live Student Phone (in normal flow during chat/extracting, absolute overlay while dissolving) -->
    <div
      v-if="phase !== 'olauda'"
      :class="
        phase === 'morphing' ? 'pointer-events-none absolute inset-x-0 top-0 z-10' : 'relative z-10'
      "
    >
      <HomeChaosOrderPhone
        :key="playbackKey"
        :phase="phase"
        :hide-sources="phase === 'morphing'"
        @switch="handleSwitchToOlauda"
      />
    </div>

    <!-- Act 2: Olauda Interface (invisible measurement pass during extracting, drawing in normal flow during morphing) -->
    <div
      v-if="phase !== 'chat'"
      ref="olaudaMeasureRef"
      :class="
        isMeasuring ? 'pointer-events-none absolute inset-x-0 top-0 opacity-0' : 'relative z-20'
      "
      :aria-hidden="isMeasuring ? 'true' : undefined"
    >
      <HomeChaosOrderOlauda
        :drawing="phase === 'morphing'"
        :measuring="isMeasuring"
        :landed-actors="landedActors"
        :exam-done="examDone"
        :exam-impact="examImpact"
        :room-strike-active="roomStrikeActive"
        :optics-ray-active="opticsRayActive"
        @update:exam-done="examDone = $event"
      />

      <!-- Reserve the discreet replay slot inside Olauda's layout so finishing never shifts height -->
      <div
        class="mt-5 flex justify-center transition-[opacity,translate] duration-450 ease-[cubic-bezier(0.16,1,0.3,1)]"
        :class="
          showReplay && phase === 'olauda'
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-1.5 opacity-0'
        "
      >
        <button
          type="button"
          :tabindex="showReplay && phase === 'olauda' ? 0 : -1"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-on-ghost-subtle transition-colors hover:bg-ghost-hover hover:text-on-ghost"
          @click="replayAnimation"
        >
          <RotateCcw :size="13" aria-hidden="true" />
          <span>{{ t('home.chaos.replay') }}</span>
        </button>
      </div>
    </div>

    <!-- Top-level GPU Morph Layer: Bezier flight trajectories + 9 morphing actors -->
    <HomeChaosOrderMorphLayer
      v-if="phase === 'morphing' && snapshots.length > 0"
      :snapshots="snapshots"
      :elapsed-ms="elapsedMs"
      :wave-origin="waveOrigin"
      :landed-actors="landedActors"
    />
  </div>
</template>
