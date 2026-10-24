import { computed, type ComputedRef } from 'vue';
import { useMediaQuery } from '@vueuse/core';

export type InputMode = 'mouse' | 'touch';

/** A text that reads the same for every input mode, or is worded for each. */
export type InputModeText = string | Record<InputMode, string>;

/**
 * How the user mainly points: `touch` when the primary pointer is a finger,
 * `mouse` for mice, trackpads and pens. It follows the primary pointer rather
 * than whether a touchscreen exists, so a touchscreen laptop still right-clicks
 * and an iPad with a trackpad still presses and holds.
 */
export function useInputMode(): {
  inputMode: ComputedRef<InputMode>;
  forInputMode: (text: InputModeText) => string;
} {
  const isCoarsePointer = useMediaQuery('(pointer: coarse)');
  const inputMode = computed<InputMode>(() =>
    isCoarsePointer.value ? 'touch' : 'mouse',
  );

  const forInputMode = (text: InputModeText) =>
    typeof text === 'string' ? text : text[inputMode.value];

  return { inputMode, forInputMode };
}
