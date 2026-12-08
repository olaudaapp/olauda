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

  it('closes the previous active tooltip when a second one claims focus', () => {
    const hideFirst = vi.fn();
    const hideSecond = vi.fn();

    claimActiveTooltip(hideFirst);
    claimActiveTooltip(hideSecond);

    expect(hideFirst).toHaveBeenCalledTimes(1);
    expect(hideSecond).not.toHaveBeenCalled();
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
