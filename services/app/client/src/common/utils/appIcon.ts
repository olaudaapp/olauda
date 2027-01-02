import { createLucideIcon } from '@lucide/vue';
import paths from '@/assets/appIcons.json';

/** The square the icons are drawn on, and the size in px they are drawn for. */
const GRID = 20;

/**
 * An icon drawn for the app, which the web and Android show.
 *
 * They are solid where a shape carries them, and share one set of values:
 * shapes reach from 1.5 to 18.5 or close to it, sized to look as large as
 * Lucide's beside them rather than to measure the same; lines and walls are
 * 1.5; every level or upright edge lies on a half, sharp on a 2x screen at
 * 20px. A corner leaves its edge 1.53 times its radius ahead, as Apple's
 * continuous corners do. The lock only shows at 16px, so its lines are 1.875
 * and its edges lie on multiples of 0.625, sharp there. The calendar app's 31
 * is set in Inter.
 *
 * Lucide supplies sizing, currentColor and accessibility attributes as for
 * its own icons.
 */
export function appIcon(name: keyof typeof paths) {
  return createLucideIcon({
    name,
    size: GRID,
    node: [
      [
        'path',
        {
          d: paths[name],
          fill: 'currentColor',
          'fill-rule': 'evenodd',
          stroke: 'none',
        },
      ],
    ],
  });
}
