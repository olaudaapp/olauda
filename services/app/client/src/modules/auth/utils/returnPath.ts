/**
 * Only paths within the app. "//host" and "/\host" are both read by browsers
 * as another origin, so neither may be followed after sign-in.
 */
export function isAppPath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.startsWith('/\\')
  );
}

/**
 * A path remembered in this tab across a round trip that may leave the app
 * (Google, a full reload). sessionStorage, not localStorage: the round trip
 * stays in this tab.
 */
export function createReturnPath(storageKey: string) {
  let fallback: string | null = null;

  function save(path: string): void {
    if (!isAppPath(path)) return;
    fallback = path;
    try {
      sessionStorage.setItem(storageKey, path);
    } catch {
      // Storage unavailable: kept in memory for this navigation.
    }
  }

  function clear(): void {
    fallback = null;
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Storage unavailable: nothing to clear.
    }
  }

  function consume(): string | null {
    const inMemory = fallback;
    fallback = null;
    try {
      const path = sessionStorage.getItem(storageKey);
      sessionStorage.removeItem(storageKey);
      if (isAppPath(path)) return path;
    } catch {
      // Storage unavailable: fall back to the path saved in this navigation.
    }
    return isAppPath(inMemory) ? inMemory : null;
  }

  return { save, clear, consume };
}
