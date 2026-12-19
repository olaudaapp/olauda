import { shallowRef } from 'vue';
import { clientPlatform } from '@/api/platform';

/*
 * The iOS app shows dialogs that hold nothing but text as the system's own
 * (ios/App/App/SheetPlugin.swift): help as a sheet, a list of facts as a sheet
 * of grouped rows, a question as an alert. Each resolves once it has closed,
 * with the action the user picked, if any. Anything with a field, a switch or
 * a picture stays a web dialog, as does every dialog on the web and Android.
 */

export interface NativeHelpSection {
  title: string;
  /** May mark words with <strong> or <b>, which show bold. */
  text: string;
}

export interface NativeDetailsValue {
  text: string;
  /** Smaller text beneath, such as an email only admins see. */
  note?: string;
  /** Shown dimmed, for a value that says there is none. */
  muted?: boolean;
  /** Makes the row tappable; the sheet closes with this action. */
  action?: string;
}

export interface NativeDetailsField {
  label: string;
  values: NativeDetailsValue[];
}

export interface NativeAlertAction {
  id: string;
  title: string;
  style?: 'default' | 'destructive' | 'cancel';
  /** The action Return picks on a hardware keyboard, shown bold. */
  preferred?: boolean;
}

interface Picked {
  action?: string;
}

interface SheetPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  showHelp(options: {
    title: string;
    description?: string;
    sections: NativeHelpSection[];
  }): Promise<Picked>;
  showDetails(options: {
    title: string;
    fields: NativeDetailsField[];
  }): Promise<Picked>;
  showAlert(options: {
    title: string;
    message?: string;
    actions: NativeAlertAction[];
  }): Promise<Picked>;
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

/** Whether dialogs show as the system's own. Reactive. */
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

/** Resolves with the action of the row tapped, or undefined when closed. */
export async function showNativeDetails(options: {
  title: string;
  fields: NativeDetailsField[];
}): Promise<string | undefined> {
  const { action } = await requirePlugin().showDetails(options);
  return action;
}

/** Resolves with the action picked, or undefined when cancelled. */
export async function showNativeAlert(options: {
  title: string;
  message?: string;
  actions: NativeAlertAction[];
}): Promise<string | undefined> {
  const { action } = await requirePlugin().showAlert(options);
  return action;
}

/** Closes the native dialog on screen, whose call resolves without an action. */
export function dismissNativeSheet() {
  plugin.value?.dismiss();
}
