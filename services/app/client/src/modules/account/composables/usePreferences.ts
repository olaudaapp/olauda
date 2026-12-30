import { computed } from 'vue';
import api, { unwrap } from '@/api/client';
import type { PreferencesDto, UpdatePreferencesDto } from '@/api/schema';
import { useTheme, type ThemeMode } from '@/common/composables/useTheme';
import { useSession } from '@/modules/auth/composables/useSession';
import {
  chosenLocale,
  languageFollowsDevice,
  type SupportedLocale,
  switchLocale,
} from '@/i18n';

/** Saves a change to the account's preferences. */
export function savePreferences(
  change: UpdatePreferencesDto,
): Promise<PreferencesDto> {
  return unwrap(api.PATCH('/user/preferences', { body: change }));
}

/** The theme and language, applied at once and kept with the account. */
export function usePreferences() {
  const { applyTheme, selectedThemeMode } = useTheme();
  const { isLoggedIn } = useSession();

  const currentTheme = computed(() => selectedThemeMode.value);
  const currentLanguage = computed(() => chosenLocale.value);

  function persist(change: UpdatePreferencesDto): void {
    if (!isLoggedIn.value) return;
    // Applied locally first; a failed save only costs the next device.
    savePreferences(change).catch(() => undefined);
  }

  function setTheme(theme: ThemeMode): void {
    applyTheme(theme);
    persist({ theme });
  }

  function setLanguage(language: SupportedLocale): void {
    void switchLocale(language);
    persist({ language });
  }

  /** Applies what the account saved, e.g. on another device. */
  async function syncFromBackend({
    theme,
    language,
  }: PreferencesDto): Promise<void> {
    if (theme && theme !== currentTheme.value) applyTheme(theme);
    if (
      !languageFollowsDevice &&
      language &&
      language !== currentLanguage.value
    ) {
      await switchLocale(language);
    }
  }

  return {
    currentTheme,
    currentLanguage,
    setTheme,
    setLanguage,
    syncFromBackend,
  };
}
