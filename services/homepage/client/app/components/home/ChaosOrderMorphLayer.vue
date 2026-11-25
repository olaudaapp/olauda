<script setup lang="ts">
import { Check } from '@lucide/vue';
import type { MorphActorId, MorphActorSnapshot, Point2D } from '~/utils/chaosMorph';
import {
  clamp01,
  easeFlight,
  easeMorphShape,
  lerp,
  mixColor,
  quadBezierPoint,
} from '~/utils/chaosMorph';

const props = defineProps<{
  snapshots: MorphActorSnapshot[];
  elapsedMs: number;
  waveOrigin: Point2D;
  landedActors: ReadonlySet<MorphActorId>;
}>();

interface ComputedActorView {
  snapshot: MorphActorSnapshot;
  rawT: number;
  u: number;
  visible: boolean;
  trailDashArray: string;
  trailDashOffset: number;
  trailOpacity: number;
  // Shared positioning
  x: number;
  y: number;
  width: number;
  height: number;
  // Text morph
  srcOpacity: number;
  dstOpacity: number;
  srcScale: number;
  dstScale: number;
  srcBlur: number;
  dstBlur: number;
  textColor: string;
  pillOpacity: number;
  // Checkbox bubble morph
  bubbleRadius: number;
  bubbleBg: string;
  bubbleTextOpacity: number;
  bubbleTextScale: number;
  bubbleCheckOpacity: number;
  bubbleCheckScale: number;
  bubbleGlowOpacity: number;
  // Photo morph
  photoRotate: number;
  photoBlur: number;
  photoCleanOpacity: number;
  photoRadius: number;
}

const actorViews = computed<ComputedActorView[]>(() =>
  props.snapshots.map((s) => {
    const rawT = clamp01((props.elapsedMs - s.delayMs) / s.durationMs);
    const u = easeFlight(rawT);
    const visible = !props.landedActors.has(s.id);

    const pos = quadBezierPoint(s.startPoint, s.controlPoint, s.endPoint, u);
    const linearCenterX = lerp(s.startPoint.x, s.endPoint.x, u);
    const linearCenterY = lerp(s.startPoint.y, s.endPoint.y, u);
    const arcOffsetX = pos.x - linearCenterX;
    const arcOffsetY = pos.y - linearCenterY;

    const archSine = Math.sin(u * Math.PI);
    const tailLen = 0.24 * archSine;
    const dashOffset = -Math.max(0, u - tailLen);

    if (s.kind === 'checkbox') {
      // Contract briskly into a circular 20x20 orb mid-arc so it drops cleanly into the checkbox socket.
      const shapeU = easeMorphShape(clamp01(rawT * 1.48));
      const width = lerp(s.srcRect.width, s.dstRect.width, shapeU);
      const height = lerp(s.srcRect.height, s.dstRect.height, shapeU);
      const radius = lerp(s.srcRadius || 16, Math.max(width, height) * 0.5, shapeU);
      const colorMix = clamp01((u - 0.35) / 0.52);

      return {
        snapshot: s,
        rawT,
        u,
        visible,
        trailDashArray: `${tailLen.toFixed(4)} 2`,
        trailDashOffset: dashOffset,
        trailOpacity: archSine * 0.52,
        x: pos.x - width * 0.5,
        y: pos.y - height * 0.5,
        width,
        height,
        srcOpacity: 0,
        dstOpacity: 0,
        srcScale: 1,
        dstScale: 1,
        srcBlur: 0,
        dstBlur: 0,
        textColor: '',
        pillOpacity: 0,
        bubbleRadius: radius,
        bubbleBg: mixColor(s.srcBg || 'var(--color-accent)', 'var(--color-action)', colorMix),
        bubbleTextOpacity: clamp01(1 - rawT * 3.8),
        bubbleTextScale: lerp(1, 0.68, clamp01(rawT * 2.8)),
        bubbleCheckOpacity: clamp01((u - 0.48) / 0.32),
        bubbleCheckScale: lerp(0.45, 1, clamp01((u - 0.48) / 0.32)),
        bubbleGlowOpacity: archSine * 0.85,
        photoRotate: 0,
        photoBlur: 0,
        photoCleanOpacity: 0,
        photoRadius: 0,
      };
    }

    if (s.kind === 'photo') {
      const width = lerp(s.srcRect.width, s.dstRect.width, u);
      const height = lerp(s.srcRect.height, s.dstRect.height, u);

      return {
        snapshot: s,
        rawT,
        u,
        visible,
        trailDashArray: `${tailLen.toFixed(4)} 2`,
        trailDashOffset: dashOffset,
        trailOpacity: archSine * 0.38,
        x: pos.x - width * 0.5,
        y: pos.y - height * 0.5,
        width,
        height,
        srcOpacity: 0,
        dstOpacity: 0,
        srcScale: 1,
        dstScale: 1,
        srcBlur: 0,
        dstBlur: 0,
        textColor: '',
        pillOpacity: 0,
        bubbleRadius: 0,
        bubbleBg: '',
        bubbleTextOpacity: 0,
        bubbleTextScale: 1,
        bubbleCheckOpacity: 0,
        bubbleCheckScale: 1,
        bubbleGlowOpacity: 0,
        photoRotate: lerp(-2.4, 0, u),
        photoBlur: lerp(1.5, 0, clamp01(u * 1.25)),
        photoCleanOpacity: clamp01((u - 0.16) / 0.62),
        photoRadius: lerp(8, 12, u),
      };
    }

    // Text actor: top-left anchored with Bezier arc offset for pixel-exact handoff at u = 1.
    const x = lerp(s.srcRect.left, s.dstRect.left, u) + arcOffsetX;
    const y = lerp(s.srcRect.top, s.dstRect.top, u) + arcOffsetY;
    const sizeRatioSrcToDst = s.dstFontSize / Math.max(1, s.srcFontSize);
    const sizeRatioDstToSrc = s.srcFontSize / Math.max(1, s.dstFontSize);

    const srcFade = s.exactText ? 0 : clamp01(1 - (u - 0.1) / 0.36);
    const dstFade = s.exactText ? 1 : clamp01((u - 0.22) / 0.42);

    // Keep inverted-card tokens (Math, B204) luminous cobalt longer before shifting into card ink.
    const colorProgress = s.id === 'math' || s.id === 'room' ? Math.pow(u, 2.2) : Math.pow(u, 1.35);

    return {
      snapshot: s,
      rawT,
      u,
      visible,
      trailDashArray: `${tailLen.toFixed(4)} 2`,
      trailDashOffset: dashOffset,
      trailOpacity: archSine * 0.38,
      x,
      y,
      width: lerp(s.srcRect.width, s.dstRect.width, u),
      height: lerp(s.srcRect.height, s.dstRect.height, u),
      srcOpacity: srcFade,
      dstOpacity: dstFade,
      srcScale: lerp(1, sizeRatioSrcToDst, u),
      dstScale: lerp(sizeRatioDstToSrc, 1, u),
      srcBlur: (1 - srcFade) * 1.8,
      dstBlur: (1 - dstFade) * 1.8,
      textColor: mixColor(s.srcColor, s.dstColor, colorProgress),
      // Delicate luminous halo peaks mid-flight and completely vanishes before landing.
      pillOpacity: Math.pow(archSine, 2.2) * 0.72,
      bubbleRadius: 0,
      bubbleBg: '',
      bubbleTextOpacity: 0,
      bubbleTextScale: 1,
      bubbleCheckOpacity: 0,
      bubbleCheckScale: 1,
      bubbleGlowOpacity: 0,
      photoRotate: 0,
      photoBlur: 0,
      photoCleanOpacity: 0,
      photoRadius: 0,
    };
  }),
);
</script>

<template>
  <div class="pointer-events-none absolute inset-0 z-30 overflow-x-clip" aria-hidden="true">
    <!-- Clipped wrapper keeps the 2.5x radial wave from ever expanding mobile viewport scrollWidth -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        class="chaos-wave-expand absolute size-[280px] rounded-full border border-accent/40 bg-radial from-accent/14 via-accent/4 to-transparent"
        :style="{
          left: `${waveOrigin.x}px`,
          top: `${waveOrigin.y}px`,
        }"
      />
    </div>

    <!-- Gossamer curved SVG flight trails (After Effects trim-paths feel) -->
    <svg class="absolute inset-0 size-full overflow-visible">
      <path
        v-for="item in actorViews"
        :key="`trail-${item.snapshot.id}`"
        :d="item.snapshot.trailPath"
        fill="none"
        stroke="var(--color-accent)"
        stroke-width="1.35"
        stroke-linecap="round"
        pathLength="1"
        :stroke-dasharray="item.trailDashArray"
        :stroke-dashoffset="item.trailDashOffset"
        :opacity="item.trailOpacity"
      />
    </svg>

    <!-- Flying Morph Actors -->
    <template v-for="item in actorViews" :key="item.snapshot.id">
      <!-- 1. User's outgoing chat bubble contracting into the checked BaseCheckbox orb -->
      <div
        v-if="item.visible && item.snapshot.kind === 'checkbox'"
        class="absolute top-0 left-0 flex items-center justify-center overflow-hidden will-change-transform"
        :style="{
          width: `${item.width}px`,
          height: `${item.height}px`,
          borderRadius: `${item.bubbleRadius}px`,
          backgroundColor: item.bubbleBg,
          transform: `translate3d(${item.x}px, ${item.y}px, 0)`,
          boxShadow: `0 0 ${18 * item.bubbleGlowOpacity}px color-mix(in oklab, var(--color-accent) ${Math.round(52 * item.bubbleGlowOpacity)}%, transparent)`,
        }"
      >
        <span
          class="whitespace-nowrap px-3 text-[12.5px] font-medium text-on-accent"
          :style="{
            opacity: item.bubbleTextOpacity,
            transform: `scale(${item.bubbleTextScale})`,
          }"
        >
          {{ item.snapshot.srcText }}
        </span>
        <Check
          class="absolute size-3.5 text-on-action"
          :stroke-width="3"
          :style="{
            opacity: item.bubbleCheckOpacity,
            transform: `scale(${item.bubbleCheckScale})`,
          }"
        />
      </div>

      <!-- 2. Blurry crooked whiteboard photo straightening & sharpening into vector schematic -->
      <div
        v-else-if="item.visible && item.snapshot.kind === 'photo'"
        class="absolute top-0 left-0 overflow-hidden border border-ghost-border shadow-card will-change-transform"
        :style="{
          width: `${item.width}px`,
          height: `${item.height}px`,
          borderRadius: `${item.photoRadius}px`,
          transform: `translate3d(${item.x}px, ${item.y}px, 0) rotate(${item.photoRotate}deg)`,
          backgroundColor: mixColor(
            item.snapshot.srcBg || 'var(--color-surface-raised)',
            'var(--color-surface-subtle)',
            item.photoCleanOpacity,
          ),
        }"
      >
        <!-- Photo layer fading out -->
        <div
          class="absolute inset-0 p-2"
          :style="{
            opacity: 1 - item.photoCleanOpacity,
            filter: `blur(${item.photoBlur}px)`,
          }"
        >
          <HomeChaosOrderOpticsSvg variant="photo" />
        </div>
        <!-- Crisp Olauda vector schematic blooming in -->
        <div
          class="absolute inset-0 bg-surface-subtle p-3"
          :style="{
            opacity: item.photoCleanOpacity,
            filter: `blur(${item.photoBlur * 0.5}px)`,
          }"
        >
          <HomeChaosOrderOpticsSvg variant="clean" />
        </div>
      </div>

      <!-- 3. Kinetic typography text actors -->
      <div
        v-else-if="item.visible && item.snapshot.kind === 'text'"
        class="absolute top-0 left-0 whitespace-nowrap will-change-transform"
        :style="{
          transform: `translate3d(${item.x}px, ${item.y}px, 0)`,
        }"
      >
        <!-- Soft cobalt glow aura peaking mid-flight (no harsh opaque box over card borders) -->
        <span
          class="pointer-events-none absolute -inset-x-2.5 -inset-y-1 -z-10 rounded-full bg-accent/14 blur-[6px]"
          :style="{ opacity: item.pillOpacity }"
        />

        <!-- Source text (dissolves cleanly mid-arc when copy expands/capitalizes) -->
        <span
          v-if="!item.snapshot.exactText && item.srcOpacity > 0.01"
          class="inline-block origin-top-left"
          :style="{
            fontSize: `${item.snapshot.srcFontSize}px`,
            fontWeight: item.snapshot.srcFontWeight,
            color: item.textColor,
            opacity: item.srcOpacity,
            transform: `scale(${item.srcScale})`,
            filter: item.srcBlur > 0.1 ? `blur(${item.srcBlur}px)` : 'none',
          }"
        >
          {{ item.snapshot.srcText }}
        </span>

        <!-- Target text (matches real Olauda DOM slot 1:1 at u = 1 for seamless lock-in) -->
        <span
          class="inline-block origin-top-left"
          :class="{ 'absolute top-0 left-0': !item.snapshot.exactText }"
          :style="{
            fontSize: `${item.snapshot.dstFontSize}px`,
            fontWeight: item.snapshot.dstFontWeight,
            lineHeight: item.snapshot.dstLineHeight,
            fontFamily: item.snapshot.dstFontFamily,
            color: item.textColor,
            opacity: item.dstOpacity,
            transform: `scale(${item.dstScale})`,
            filter: item.dstBlur > 0.1 ? `blur(${item.dstBlur}px)` : 'none',
          }"
        >
          {{ item.snapshot.dstText }}
        </span>
      </div>
    </template>
  </div>
</template>
