import { createLucideIcon } from 'lucide-original';
import paths from '@/assets/appIcons.json';

// Every icon but the app's own keeps its Lucide implementation.
export * from 'lucide-original';

/** The square the icons are drawn on, and the size in px they are drawn for. */
const GRID = 20;

/*
 * The icons of the places in the app and its lock, drawn for it. `@lucide/vue`
 * stands for this file wherever the app is built except for iOS, whose icons are
 * the system's (iosIcons.ts), so they show wherever their Lucide names are used.
 *
 * They are solid where a shape carries them, and share one set of values:
 * shapes reach from 1.5 to 18.5 or close to it, sized to look as large as
 * Lucide's beside them rather than to measure the same; lines and walls are
 * 1.5; every level or upright edge lies on a half, sharp on a 2x screen at
 * 20px. A corner leaves its edge 1.53 times its radius ahead, as Apple's
 * continuous corners do. The lock only shows at 16px, so its lines are 1.875
 * and its edges lie on multiples of 0.625, sharp there.
 *
 * Lucide supplies sizing, currentColor and accessibility attributes as for
 * its own icons.
 */
function appIcon(name: keyof typeof paths) {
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

export const Home = appIcon('home');
export const ListTodo = appIcon('tasks');
export const CalendarDays = appIcon('schedule');
export const NotebookText = appIcon('notes');
export const Search = appIcon('search');
export const PanelLeft = appIcon('sidebar');
export const Lock = appIcon('lock');

// A new note looks like the notes it joins, as a new task does.
export { Home as House, NotebookText as NotebookPen };
