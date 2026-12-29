import { registerPlugin } from '@capacitor/core';
import type { ThemeMode } from '@/common/composables/useTheme';

interface ThemePlugin {
  setMode(options: { mode: ThemeMode }): void;
}

/**
 * The appearance of everything the iOS app shows natively
 * (ios/App/App/ThemePlugin.swift). Its setter answers nothing, so a call costs
 * one message and no promise.
 */
export const nativeTheme = registerPlugin<ThemePlugin>('Theme');
