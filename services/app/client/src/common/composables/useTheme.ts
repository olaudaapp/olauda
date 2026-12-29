import { ref } from 'vue';

const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const isThemeMode = (value: string): value is ThemeMode =>
  (THEME_MODES as readonly string[]).includes(value);

// public/theme-init.js reads this key before the bundle loads; keep them in sync.
const LOCAL_STORAGE_KEY = 'theme-preference2gl';

const selectedThemeMode = ref<ThemeMode>('system');
const appliedThemeClass = ref<'light' | 'dark'>('dark');

// Absent where tests run without a DOM.
const darkSchemeQuery =
  typeof window === 'undefined'
    ? null
    : window.matchMedia('(prefers-color-scheme: dark)');

function applyThemeClass(isDark: boolean) {
  document.documentElement.classList.toggle('dark', isDark);
  // The installed web app's title and status bar.
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => (meta.content = isDark ? '#0f0f0f' : '#ffffff'));
  appliedThemeClass.value = isDark ? 'dark' : 'light';
}

// Storage can be blocked or full (private modes, site settings); the theme
// then follows the system and a choice lasts until the page is left.
function readStoredMode(): ThemeMode | null {
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    return stored && isThemeMode(stored) ? stored : null;
  } catch {
    return null;
  }
}

function storeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, mode);
  } catch {
    // See readStoredMode.
  }
}

function applyTheme(mode: ThemeMode) {
  selectedThemeMode.value = mode;
  storeMode(mode);
  applyThemeClass(
    mode === 'system' ? !!darkSchemeQuery?.matches : mode === 'dark',
  );
}

function initializeTheme() {
  applyTheme(readStoredMode() ?? 'system');
}

darkSchemeQuery?.addEventListener('change', (event) => {
  if (selectedThemeMode.value === 'system') applyThemeClass(event.matches);
});

export function useTheme() {
  return {
    selectedThemeMode,
    appliedThemeClass,
    applyTheme,
    initializeTheme,
  };
}
