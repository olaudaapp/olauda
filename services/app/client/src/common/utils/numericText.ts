export interface NumericTextPart {
  /**
   * Names the part's place: a digit is counted from the end of its number, so
   * the ones stay the ones when a number gains a digit in front.
   */
  key: string;
  text: string;
  isDigit: boolean;
  /** Text with a digit on either side, such as the colon of a time. */
  isSeparator: boolean;
}

/** Takes a text apart into the digits of its numbers and the text around them. */
export function splitNumericText(text: string): NumericTextPart[] {
  // Splitting at a group puts the numbers at the odd positions.
  const runs = text.split(/(\d+)/);

  return runs.flatMap((run, index): NumericTextPart[] => {
    if (index % 2 === 1) {
      return [...run].map((digit, position) => ({
        key: `${index}:${run.length - position}`,
        text: digit,
        isDigit: true,
        isSeparator: false,
      }));
    }
    if (!run) return [];
    const isSeparator = index > 0 && index < runs.length - 1;
    return [{ key: `${index}`, text: run, isDigit: false, isSeparator }];
  });
}

/**
 * Whether the numbers of a text went up (1) or down (-1), by the first one
 * that changed: from 08:55 to 09:00 the time is later, though its minutes are
 * fewer.
 */
export function numericTrend(from: string, to: string): 1 | -1 {
  const before = from.match(/\d+/g) ?? [];
  const after = to.match(/\d+/g) ?? [];

  for (const [index, number] of after.entries()) {
    const change = Number(number) - Number(before[index] ?? 0);
    if (change !== 0) return change > 0 ? 1 : -1;
  }
  return after.length < before.length ? -1 : 1;
}
