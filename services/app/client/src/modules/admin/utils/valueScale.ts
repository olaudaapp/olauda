/** Round step sizes within one power of ten, from finest to coarsest. */
const STEP_FACTORS = [1, 2, 2.5, 5, 10] as const;

export interface ValueScale {
  /** The value at the top of the plot. */
  top: number;
  /** Equally spaced values from 0 up to `top`, both included; empty when there is nothing to scale. */
  ticks: number[];
}

export interface ValueScaleOptions {
  /** The most intervals the ticks may split the scale into. */
  maxSteps?: number;
  /** A fixed top, e.g. 200 % for two vCPUs; rounded up from the highest value otherwise. */
  top?: number;
  /** Values count things, so no tick falls between two whole numbers. */
  whole?: boolean;
}

// Multiples of a step like 0.1 drift in binary floating point (0.30000000000000004).
const tidy = (value: number) => Number(value.toPrecision(12));

function roundSteps(least: number, whole: boolean) {
  const magnitude = 10 ** Math.floor(Math.log10(least));
  return [magnitude, magnitude * 10]
    .flatMap((base) => STEP_FACTORS.map((factor) => tidy(base * factor)))
    .filter((step) => step >= least && (!whole || Number.isInteger(step)));
}

/**
 * A scale for a chart's value axis with ticks at round values: the finest round
 * step that splits it into at most `maxSteps` intervals. A fixed top needs a
 * step that divides it evenly and falls back to a single interval without one.
 */
export function valueScale(
  highest: number,
  { maxSteps = 4, top, whole = false }: ValueScaleOptions,
): ValueScale {
  const span = top ?? highest;
  if (!(span > 0)) return { top: 0, ticks: [] };

  const least = whole ? Math.max(span / maxSteps, 1) : span / maxSteps;
  const steps = roundSteps(least, whole);
  const step =
    top === undefined
      ? steps[0]!
      : (steps.find((candidate) => Number.isInteger(tidy(top / candidate))) ??
        top);

  const count = Math.ceil(tidy(span / step));
  const ticks = Array.from({ length: count + 1 }, (_, i) => tidy(i * step));
  return { top: ticks.at(-1)!, ticks };
}
