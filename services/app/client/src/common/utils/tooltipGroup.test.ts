import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COLD_OPEN_DELAY_MS,
  WARM_WINDOW_MS,
  claimActiveTooltip,
  coolDownTooltips,
  releaseActiveTooltip,
  resetTooltipGroup,
  tooltipOpenDelay,
} from './tooltipGroup';

describe('tooltipGroup', () => {
  beforeEach(() => {
    resetTooltipGroup();
  });

  it('waits on the first hover and opens immediately while warm', () => {
    const hideFirst = vi.fn();
    expect(tooltipOpenDelay(1_000)).toBe(COLD_OPEN_DELAY_MS);

    claimActiveTooltip(hideFirst);
    expect(tooltipOpenDelay(1_050)).toBe(0);

    releaseActiveTooltip(hideFirst, 1_100);
    expect(tooltipOpenDelay(1_100 + WARM_WINDOW_MS - 1)).toBe(0);
    expect(tooltipOpenDelay(1_100 + WARM_WINDOW_MS)).toBe(COLD_OPEN_DELAY_MS);
  });

  it('lets a second tooltip take over from the one on screen', () => {
    const hideFirst = vi.fn();
    const hideSecond = vi.fn();

    expect(claimActiveTooltip(hideFirst)).toBe(false);
    expect(claimActiveTooltip(hideSecond)).toBe(true);

    expect(hideFirst).toHaveBeenCalledTimes(1);
    expect(hideSecond).not.toHaveBeenCalled();
  });

  it('keeps a tooltip on screen that the pointer comes back to', () => {
    const hide = vi.fn();

    claimActiveTooltip(hide);
    expect(claimActiveTooltip(hide)).toBe(false);

    expect(hide).not.toHaveBeenCalled();
  });

  it('cools down right away on explicit dismissal', () => {
    const hide = vi.fn();
    claimActiveTooltip(hide);
    releaseActiveTooltip(hide, 1_000);
    expect(tooltipOpenDelay(1_100)).toBe(0);

    coolDownTooltips();
    expect(tooltipOpenDelay(1_100)).toBe(COLD_OPEN_DELAY_MS);
  });
});
