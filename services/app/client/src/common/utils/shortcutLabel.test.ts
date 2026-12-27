import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyLabels, shortcutText } from './shortcutLabel';

const useDevice = (platform: string) =>
  vi.stubGlobal('window', { navigator: { platform, userAgent: '' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('shortcut labels', () => {
  it('spells the keys out on Windows and Linux', () => {
    useDevice('Win32');
    expect(shortcutText(['ctrl', 'k'])).toBe('Ctrl K');
    expect(shortcutText(['ctrl', 'shift', 'd'])).toBe('Ctrl Shift D');
    expect(keyLabels(['alt', 'n'])).toEqual(['Alt', 'N']);
  });

  it("writes symbols in the system's own order on a Mac", () => {
    useDevice('MacIntel');
    expect(shortcutText(['ctrl', 'k'])).toBe('⌘K');
    expect(shortcutText(['ctrl', 'shift', 'd'])).toBe('⇧⌘D');
    expect(keyLabels(['alt', 'n'])).toEqual(['⌥', 'N']);
  });
});
