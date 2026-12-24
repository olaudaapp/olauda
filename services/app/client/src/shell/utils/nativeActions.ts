import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';

/**
 * What the system asks the app to do from outside it: a quick action of the
 * app's icon or widget, and on iOS an App Shortcut or Siri.
 */
export type NativeAction =
  | 'new-task'
  | 'new-note'
  | 'scan-documents'
  | 'upload-files'
  | 'open-schedule'
  | 'open-tasks'
  | 'open-notes';

interface PickedFile {
  /** A `file:` URL the web view reads through Capacitor. */
  path: string;
  name: string;
  type: string;
}

interface AppActionsPlugin {
  /** The system's file pickers, which need no selection in the page first. */
  pickFiles(): Promise<{ files: PickedFile[] }>;
  /** The document camera returns the scanned pages as one PDF. */
  scanDocuments(): Promise<{ files: PickedFile[] }>;
  addListener(
    event: 'action',
    /** `groupId` is the group the widget is set to, if the user chose one. */
    listener: (action: { kind: string; groupId?: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'share',
    listener: (event: { files: PickedFile[] }) => void,
  ): Promise<PluginListenerHandle>;
  /** The page of a tapped widget or Spotlight result. */
  addListener(
    event: 'open',
    listener: (target: { path: string }) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The app's own native code (ios/App/App/AppActionsPlugin.swift,
 * android/app/src/main/java/com/olauda/app/AppActionsPlugin.java). An event
 * from before the web app listened, such as the one that launched the app,
 * arrives once it does.
 */
export const appActions = registerPlugin<AppActionsPlugin>('AppActions');

const NATIVE_ACTIONS: readonly string[] = [
  'new-task',
  'new-note',
  'scan-documents',
  'upload-files',
  'open-schedule',
  'open-tasks',
  'open-notes',
] satisfies readonly NativeAction[];

/** A newer app may send an action this build does not know. */
export const isNativeAction = (kind: string): kind is NativeAction =>
  NATIVE_ACTIONS.includes(kind);

/**
 * Lets the user pick files with the system's pickers. The page's own picker
 * opens only from a selection in the page, which an action from outside the
 * app does not come with.
 */
export async function pickNativeFiles(): Promise<File[]> {
  const { files } = await appActions.pickFiles();
  return files.length ? readNativeFiles(files) : [];
}

/** Cancelling returns no pages. An unavailable camera should explain why nothing opened. */
export async function scanNativeDocuments(): Promise<File[]> {
  try {
    const { files } = await appActions.scanDocuments();
    return files.length ? await readNativeFiles(files) : [];
  } catch {
    useToast().error(i18n.global.t('tasks.errors.scan_documents'));
    return [];
  }
}

export async function readNativeFiles(files: PickedFile[]): Promise<File[]> {
  if (!files.length) throw new Error('Empty share');
  // The files are on the device; fetch reads them through Capacitor's local
  // server, no request leaves it.
  return Promise.all(
    files.map(async ({ path, name, type }) => {
      const response = await fetch(Capacitor.convertFileSrc(path));
      if (!response.ok) throw new Error('Cannot read shared file');
      return new File([await response.blob()], name, { type });
    }),
  );
}
