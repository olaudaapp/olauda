import type { ViewportPoint } from '@/modules/admin/types';

/** Where a tooltip points at a bar or a cell of a chart. */
export function topCentreOf(element: Element): ViewportPoint {
  const { left, top, width } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top };
}
