/**
 * Opens and closes `<details>` by animating their content's height. `isOpen`
 * changes at the click, not when the animation ends, so anything bound to it
 * (an icon's rotation) moves in step with the height.
 *
 * The summary's click calls `toggle`, the details' toggle event `sync`, and
 * the content to animate carries `data-details-content`.
 */
export function useAnimatedDetails() {
  const openKeys = reactive(new Set<string>());
  const running = new Map<string, Animation>();

  function toggle(event: MouseEvent, key: string) {
    const details = (event.currentTarget as HTMLElement).closest('details');
    const content = details?.querySelector<HTMLElement>('[data-details-content]');
    if (!details || !content || prefersReducedMotion()) return;
    event.preventDefault();

    const opening = !openKeys.has(key);
    // Measured before opening: a closed details renders no content, so it starts at 0.
    const from = details.open ? content.getBoundingClientRect().height : 0;
    if (opening) {
      openKeys.add(key);
      details.open = true;
    } else {
      openKeys.delete(key);
    }

    const full = content.scrollHeight;
    const to = opening ? full : 0;
    // Started before the one it replaces is cancelled, so a reversal carries on from where it is.
    const animation = animateHeight(content, from, to, full ? Math.abs(to - from) / full : 1);
    running.get(key)?.cancel();
    running.set(key, animation);
    animation.onfinish = () => {
      running.delete(key);
      if (!opening) details.open = false;
    };
  }

  /** Follows a details the browser opened or closed itself, as for find in page. */
  function sync(event: Event, key: string) {
    if (running.has(key)) return;
    if ((event.target as HTMLDetailsElement).open) openKeys.add(key);
    else openKeys.delete(key);
  }

  return { isOpen: (key: string) => openKeys.has(key), toggle, sync };
}
