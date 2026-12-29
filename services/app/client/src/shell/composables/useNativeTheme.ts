import { watch } from 'vue';
import { useTheme } from '@/common/composables/useTheme';
import { nativeTheme } from '@/shell/utils/nativeTheme';

/**
 * Gives the iOS app's own bars, menus and sheets the theme chosen in the app.
 * It passes on the mode, not the theme it comes to: forcing an appearance also
 * forces the page's `prefers-color-scheme`, so with "system" the app would no
 * longer notice the device changing its own.
 */
export function useNativeTheme(): void {
  const { selectedThemeMode } = useTheme();
  watch(selectedThemeMode, (mode) => nativeTheme.setMode({ mode }), {
    immediate: true,
  });
}
