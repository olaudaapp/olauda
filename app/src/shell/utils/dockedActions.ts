/** A docked page action's box, from the dock's bottom right corner, in px. */
export interface DockBox {
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** A docked page action as the dock sees it: where it is and what it shows. */
export interface DockedAction {
  box: DockBox;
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

function outermostFirst<T extends DockedAction>(actions: T[]) {
  return [...actions].sort((a, b) => a.box.right - b.box.right);
}

/**
 * Pairs the actions leaving the dock with the ones arriving in it. An action
 * that looks the same on both sides stays itself, wherever it ends up. The
 * rest pair up from the dock's outer end, where it is anchored, so the action
 * at the end turns into the next page's; whatever is left over leaves or
 * enters on its own.
 */
export function pairDockedActions<
  Old extends DockedAction,
  New extends DockedAction,
>(olds: Old[], news: New[]): DockedActionPairing<Old, New> {
  const unpairedOlds = outermostFirst(olds);
  const unpairedNews: New[] = [];
  const pairs: [Old, New][] = [];

  for (const arriving of outermostFirst(news)) {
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

  const morphs = Math.min(unpairedOlds.length, unpairedNews.length);
  unpairedOlds.slice(0, morphs).forEach((old, i) => {
    const arriving = unpairedNews[i];
    if (arriving) pairs.push([old, arriving]);
  });

  return {
    pairs,
    leaving: unpairedOlds.slice(morphs),
    entering: unpairedNews.slice(morphs),
  };
}
