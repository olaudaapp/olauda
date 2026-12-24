import { clientPlatform } from '@/api/platform';

interface KeyboardPlugin {
  show(): void;
}

let keyboard: KeyboardPlugin | undefined;

/**
 * Focuses a field with the keyboard open, for a form opened from outside the
 * page, such as from a widget. iOS opens the keyboard with the focus; Android
 * does so only after a tap in the page and needs the app's own native code
 * (android/app/src/main/java/com/olauda/app/KeyboardPlugin.java).
 */
export function focusWithKeyboard(field: { focus: () => void } | null) {
  field?.focus();
  if (clientPlatform !== 'android') return;
  void import('@capacitor/core').then(({ registerPlugin }) => {
    keyboard ??= registerPlugin<KeyboardPlugin>('Keyboard');
    keyboard.show();
  });
}
