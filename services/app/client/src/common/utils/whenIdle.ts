/**
 * Runs `task` once the browser has nothing more urgent to do, or after
 * `fallbackMs` where it cannot tell, as in Safari. Returns how to call it off.
 */
export function whenIdle(task: () => void, fallbackMs = 1500): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(task, fallbackMs);
  return () => window.clearTimeout(handle);
}
