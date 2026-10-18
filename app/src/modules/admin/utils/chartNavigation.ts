/**
 * The data point a key moves to from `current` among `count` points, laid out
 * in rows of `columns`: arrows step to the neighbours, Home and End to the ends
 * of the row. Rows only exist with `columns`; without them, up and down are
 * left to the page. `undefined` when the key does not move.
 */
export function steppedIndex(
  key: string,
  current: number | null,
  count: number,
  columns?: number,
): number | undefined {
  if (!count) return undefined;
  const last = count - 1;
  const rowLength = columns ?? count;
  const rowStart = current === null ? 0 : current - (current % rowLength);

  switch (key) {
    case 'ArrowRight':
      return current === null ? 0 : Math.min(current + 1, last);
    case 'ArrowLeft':
      return current === null ? last : Math.max(current - 1, 0);
    case 'Home':
      return rowStart;
    case 'End':
      return Math.min(rowStart + rowLength - 1, last);
    case 'ArrowDown':
      if (columns === undefined) return undefined;
      if (current === null) return 0;
      return current + columns <= last ? current + columns : current;
    case 'ArrowUp':
      if (columns === undefined) return undefined;
      if (current === null) return 0;
      return current - columns >= 0 ? current - columns : current;
    default:
      return undefined;
  }
}
