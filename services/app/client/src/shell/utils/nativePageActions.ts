import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ScreenRect } from '@/common/utils/nativeMenu';

/** A page action as the iOS app's system glass buttons show it. */
export interface NativePageAction {
  id: string;
  /** What VoiceOver reads. */
  label: string;
  /** The button's text, for an action that shows one. */
  title?: string;
  /** An SF Symbol, or an image of the app's own. */
  symbol?: string;
  highlighted: boolean;
  disabled: boolean;
}

interface PageActionsPlugin {
  /** Whether the system's glass buttons show the actions: from iOS 26 on. */
  isAvailable(): Promise<{ available: boolean }>;
  setActions(options: {
    actions: NativePageAction[];
    /** Above the tab bar, rather than at the bottom edge. */
    aboveBar: boolean;
  }): void;
  setHidden(options: { hidden: boolean; animated: boolean }): void;
  addListener(
    event: 'select',
    listener: (selection: { id: string; anchor: ScreenRect }) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The page's actions beside the iOS app's system tab bar
 * (ios/App/App/PageActionsPlugin.swift). Its setters answer nothing, so a
 * call costs one message and no promise.
 */
export const nativePageActions =
  registerPlugin<PageActionsPlugin>('PageActions');

/** A page action read from its web button, which a tap on its native one clicks. */
export interface PageActionButton {
  action: NativePageAction;
  button: HTMLButtonElement;
}

/**
 * The page actions rendered in `container` (AppPageActions), in the order
 * they show. Their buttons say what they show: an SF Symbol, text, and
 * whether they are highlighted (BaseButton). `idOf` names each button.
 */
export function readPageActions(
  container: Element,
  idOf: (button: HTMLButtonElement) => string,
): PageActionButton[] {
  const groups = Array.from(
    container.querySelectorAll<HTMLElement>(':scope > [data-page-actions]'),
  );
  // Trailing actions reach the outer end through CSS order, not the DOM's.
  const isTrailing = (group: HTMLElement) =>
    'pageActionsTrailing' in group.dataset;
  const ordered = [
    ...groups.filter((group) => !isTrailing(group)),
    ...groups.filter(isTrailing),
  ];
  return ordered.flatMap((group) =>
    Array.from(group.querySelectorAll('button'), (button) => ({
      action: describeButton(button, idOf(button)),
      button,
    })),
  );
}

function describeButton(
  button: HTMLButtonElement,
  id: string,
): NativePageAction {
  const text = button.textContent?.trim() || undefined;
  const symbol = button.dataset.sfSymbol;
  const label = button.getAttribute('aria-label') ?? text ?? '';
  return {
    id,
    label,
    // Without a symbol to show, the button says what it does in words.
    title: text ?? (symbol ? undefined : label),
    symbol,
    highlighted: 'highlighted' in button.dataset,
    disabled: button.disabled,
  };
}
