/** A docked page action's box, from the dock's bottom right corner, in px. */
export interface DockBox {
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** The end of the dock an action stands at and moves with. */
export type DockSide = 'start' | 'end';

/** A docked page action as the dock sees it: where it is and what it shows. */
export interface DockedAction {
  box: DockBox;
  side: DockSide;
  /** Equal for two actions that draw the same content, whatever their size. */
  look: string;
}

export interface DockedActionPairing<Old, New> {
  /** An action turning into the one taking its place. */
  pairs: [Old, New][];
  leaving: Old[];
  entering: New[];
}

/** Less than half a pixel apart on every side. */
export function boxesMatch(a: DockBox, b: DockBox) {
  return (
    Math.abs(a.right - b.right) < 0.5 &&
    Math.abs(a.bottom - b.bottom) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

const SIDES: readonly DockSide[] = ['start', 'end'];

/** The actions at `side` of the dock, from its outer end inwards. */
function outermostFirst<T extends DockedAction>(actions: T[], side: DockSide) {
  const inwards = side === 'end' ? 1 : -1;
  return actions
    .filter((action) => action.side === side)
    .sort((a, b) => inwards * (a.box.right - b.box.right));
}

/**
 * Pairs the actions leaving the dock with the ones arriving in it. An action
 * that looks the same on both sides stays itself, wherever it ends up. The
 * rest pair up at each end of the dock, from the outside in, so the action at
 * an end turns into the next page's there; whatever is left over leaves or
 * enters on its own.
 */
export function pairDockedActions<
  Old extends DockedAction,
  New extends DockedAction,
>(olds: Old[], news: New[]): DockedActionPairing<Old, New> {
  const unpairedOlds = [...olds];
  const unpairedNews: New[] = [];
  const pairs: [Old, New][] = [];

  const arrivals = SIDES.flatMap((side) => outermostFirst(news, side));
  for (const arriving of arrivals) {
    const twins = unpairedOlds.filter((old) => old.look === arriving.look);
    const nearest = twins.reduce<Old | undefined>(
      (best, old) =>
        best &&
        Math.abs(best.box.right - arriving.box.right) <=
          Math.abs(old.box.right - arriving.box.right)
          ? best
          : old,
      undefined,
    );
    if (nearest) {
      unpairedOlds.splice(unpairedOlds.indexOf(nearest), 1);
      pairs.push([nearest, arriving]);
    } else {
      unpairedNews.push(arriving);
    }
  }

  const leaving: Old[] = [];
  const entering: New[] = [];
  for (const side of SIDES) {
    const from = outermostFirst(unpairedOlds, side);
    const to = outermostFirst(unpairedNews, side);
    const morphs = Math.min(from.length, to.length);
    from.slice(0, morphs).forEach((old, i) => pairs.push([old, to[i]!]));
    leaving.push(...from.slice(morphs));
    entering.push(...to.slice(morphs));
  }

  return { pairs, leaving, entering };
}
