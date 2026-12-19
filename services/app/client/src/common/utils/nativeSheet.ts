import { shallowRef } from 'vue';
import { clientPlatform } from '@/api/platform';

/*
 * The iOS app shows help that is only text (BaseHelpModal) as the system's
 * own sheet (ios/App/App/SheetPlugin.swift), which resolves once it has
 * closed. Help with content of its own, and every dialog on the web and
 * Android, stays the web's.
 */

export interface NativeHelpSection {
  title: string;
  /** May mark words with <strong> or <b>, which show bold. */
  text: string;
}

interface SheetPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  showHelp(options: {
    title: string;
    description?: string;
    sections: NativeHelpSection[];
  }): Promise<void>;
  dismiss(): void;
}

const plugin = shallowRef<SheetPlugin | null>(null);

// Capacitor is loaded only in the app, so the web bundle does without it. A
// version without the plugin rejects, and a dialog opened before it answers
// is the web's.
if (clientPlatform === 'ios') {
  void import('@capacitor/core').then(async ({ registerPlugin }) => {
    const sheets = registerPlugin<SheetPlugin>('Sheet');
    try {
      const { available } = await sheets.isAvailable();
      if (available) plugin.value = sheets;
    } catch {
      // An app built before the plugin keeps the web's dialogs.
    }
  });
}

/** Whether help shows as the system's sheet. Reactive. */
export function canShowNativeSheets(): boolean {
  return plugin.value !== null;
}

function requirePlugin(): SheetPlugin {
  if (!plugin.value) throw new Error('Native sheets are not available');
  return plugin.value;
}

export async function showNativeHelp(options: {
  title: string;
  description?: string;
  sections: NativeHelpSection[];
}): Promise<void> {
  await requirePlugin().showHelp(options);
}

/** Closes the native sheet on screen. */
export function dismissNativeSheet() {
  plugin.value?.dismiss();
}
