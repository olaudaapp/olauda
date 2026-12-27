import { devicePlatform } from './devicePlatform';

/** The order a Mac names the modifier keys in; `ctrl` stands for its ⌘. */
const MAC_MODIFIERS = ['alt', 'shift', 'ctrl'];

/** What this device calls the keys of a shortcut, in the order it names them. */
export function keyLabels(keys: string[]): string[] {
  const { isMac, shortcutSymbol, optionSymbol, shiftSymbol } = devicePlatform();
  const labels: Record<string, string> = {
    ctrl: shortcutSymbol,
    alt: optionSymbol,
    shift: shiftSymbol,
  };
  const ordered = isMac
    ? [
        ...MAC_MODIFIERS.filter((key) => keys.includes(key)),
        ...keys.filter((key) => !MAC_MODIFIERS.includes(key)),
      ]
    : keys;
  return ordered.map((key) => labels[key] ?? key.toUpperCase());
}

/** A shortcut in one piece of text: “⇧⌘D” on a Mac, else “Ctrl Shift D”. */
export function shortcutText(keys: string[]): string {
  return keyLabels(keys).join(devicePlatform().isMac ? '' : ' ');
}
