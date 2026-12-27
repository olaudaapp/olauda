<script setup lang="ts">
/*
 * A date as the day picker and the month view both draw it, so a row of the
 * month view turns into the picker without a seam. Its parent is the `group`
 * that is pressed and focused.
 */
withDefaults(
  defineProps<{
    label: string;
    isToday?: boolean;
    /** Circled in: the picked day, or today among the months. */
    isFilled?: boolean;
    /** Sits on an action-colored surface behind the circle (a holiday band). */
    onAction?: boolean;
    /** Steps back, as the day has nothing on it. */
    isMuted?: boolean;
  }>(),
  { isToday: false, isFilled: false, onAction: false, isMuted: false },
);
</script>

<template>
  <span
    data-day-circle
    class="relative isolate flex size-10 items-center justify-center rounded-full text-lg tabular-nums transition-[scale] duration-150 ease-out group-active:scale-90 group-focus-visible:focus-outline group-has-focus-visible:focus-outline motion-reduce:transition-none"
  >
    <!-- Grows in on a settling curve but shrinks away quickly, so a tap answers at once without the outgoing circle lingering. -->
    <span
      class="absolute inset-0 -z-1 rounded-full transition-[scale,opacity] motion-reduce:transition-none"
      :class="[
        isToday ? 'bg-accent' : 'bg-action',
        'forced-colors:bg-[Highlight]',
        isFilled
          ? 'scale-100 opacity-100 duration-400 ease-(--ease-settle)'
          : 'scale-0 opacity-0 duration-200 ease-out',
      ]"
      aria-hidden="true"
    />
    <span
      class="transition-colors motion-reduce:transition-none"
      :class="
        isFilled
          ? [
              'font-bold duration-200 forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none',
              isToday ? 'text-on-accent' : 'text-on-action',
            ]
          : [
              'duration-150',
              isToday
                ? 'text-accent font-bold'
                : onAction
                  ? 'text-on-action font-bold'
                  : isMuted
                    ? 'text-on-ghost-muted font-medium'
                    : 'text-on-ghost font-medium',
            ]
      "
    >
      {{ label }}
    </span>
  </span>
</template>
