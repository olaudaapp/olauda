import { createSharedComposable, useNow } from '@vueuse/core';

const TICK_MS = 60_000;

/**
 * The time to the minute, for what is worded by how near it is, such as
 * "Today", and has to move on after midnight. One timer serves everyone.
 */
export const useMinuteClock = createSharedComposable(() =>
  useNow({ interval: TICK_MS }),
);
