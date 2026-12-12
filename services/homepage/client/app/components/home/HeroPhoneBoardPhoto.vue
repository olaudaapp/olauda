<template>
  <!-- A hasty classroom snapshot of the refraction diagram on the whiteboard -->
  <svg viewBox="0 0 200 84" class="h-full w-full text-[oklch(0.2_0.01_255)]" aria-hidden="true">
    <!-- Glass medium lower half -->
    <rect x="0" y="42" width="200" height="42" fill="currentColor" fill-opacity="0.08" />

    <!-- Horizon boundary -->
    <line
      x1="8"
      y1="42"
      x2="192"
      y2="42"
      stroke="currentColor"
      stroke-opacity="0.36"
      stroke-width="1.3"
    />

    <!-- Normal dashed axis -->
    <line
      x1="92"
      y1="6"
      x2="92"
      y2="78"
      stroke="currentColor"
      stroke-opacity="0.4"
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

    <!-- Refraction ray -->
    <path
      d="M 28 14 L 92 42 L 132 74"
      fill="none"
      stroke="currentColor"
      stroke-opacity="0.72"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- Refraction vertex -->
    <circle cx="92" cy="42" r="3.5" fill="currentColor" />

    <text
      x="110"
      y="20"
      fill="currentColor"
      fill-opacity="0.55"
      font-size="8.5"
      font-family="ui-sans-serif, system-ui, sans-serif"
    >
      n₁ · sin α = n₂ · sin β
    </text>
  </svg>
</template>
