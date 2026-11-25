<script setup lang="ts">
withDefaults(
  defineProps<{
    /** "photo" mimics a hasty classroom snapshot; "clean" is Olauda's crisp schematic. */
    variant?: 'photo' | 'clean';
    /** Draws the cobalt refraction ray along the glass boundary on arrival. */
    animateRay?: boolean;
  }>(),
  {
    variant: 'clean',
    animateRay: false,
  },
);
</script>

<template>
  <svg
    viewBox="0 0 200 84"
    class="h-full w-full"
    :class="variant === 'photo' ? 'text-[oklch(0.2_0.01_255)]' : 'text-on-ghost'"
    aria-hidden="true"
  >
    <!-- Glass medium lower half -->
    <rect
      x="0"
      y="42"
      width="200"
      height="42"
      fill="currentColor"
      :fill-opacity="variant === 'photo' ? 0.08 : 0.045"
    />

    <!-- Horizon boundary -->
    <line
      x1="8"
      y1="42"
      x2="192"
      y2="42"
      stroke="currentColor"
      :stroke-opacity="variant === 'photo' ? 0.36 : 0.24"
      :stroke-width="variant === 'photo' ? 1.3 : 1"
    />

    <!-- Normal dashed axis -->
    <line
      x1="92"
      y1="6"
      x2="92"
      y2="78"
      stroke="currentColor"
      :stroke-opacity="variant === 'photo' ? 0.4 : 0.3"
      stroke-dasharray="3 3"
      stroke-width="1"
    />

    <!-- Incident & refracted angle arcs -->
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

    <!-- Continuous refraction ray so pathLength draws seamlessly across the vertex -->
    <path
      d="M 28 14 L 92 42 L 132 74"
      fill="none"
      :stroke="variant === 'photo' ? 'currentColor' : 'var(--color-accent)'"
      :stroke-opacity="variant === 'photo' ? 0.72 : 1"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      pathLength="1"
      :class="{ 'chaos-ray-draw': variant === 'clean' && animateRay }"
    />

    <!-- Focal refraction vertex -->
    <circle
      cx="92"
      cy="42"
      r="3.5"
      :fill="variant === 'photo' ? 'currentColor' : 'var(--color-accent)'"
      class="transition-transform duration-300 ease-out"
      :style="
        variant === 'clean' && animateRay
          ? { transformOrigin: '92px 42px', animationDelay: '220ms' }
          : undefined
      "
    />

    <text
      x="110"
      y="20"
      fill="currentColor"
      :fill-opacity="variant === 'photo' ? 0.55 : 0.62"
      font-size="8.5"
      font-family="ui-sans-serif, system-ui, sans-serif"
    >
      n₁ · sin α = n₂ · sin β
    </text>
  </svg>
</template>
