import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  readMenuEntries,
  toNativeSections,
  type NativeMenuSection,
  type ScreenRect,
} from '@/common/utils/nativeMenu';

/** A page action as the iOS app's system glass buttons show it. */
export interface NativePageAction {
  /** Stays the same for as long as the web's button does. */
  id: string;
  /** What VoiceOver reads. */
  label: string;
  /** The button's text, for an action that shows one. */
  title?: string;
  /** An SF Symbol, or an image of the app's own. */
  symbol?: string;
  /** Stands in for the text where there is no room for it (`data-compact-symbol`). */
  compactSymbol?: string;
  highlighted: boolean;
  disabled: boolean;
  /**
   * One of the actions that stay at the outer end, such as the button to
   * create something, rather than the page's own (`trailing` of
   * AppPageActions): beside the tab bar, they stand at its other end.
   */
  trailing: boolean;
  /**
   * The menu the button opens itself, as a press on it, so the item the
   * finger is lifted on is picked.
   */
  menu?: NativeMenuSection[];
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
  /**
   * Whether the actions stand in the tab bar's row, at either end of it, as
   * on a landscape iPhone, or above a bar at the screen's side, as on an
   * iPhone Duo, rather than in a row of their own at the page's bottom.
   */
  getPlacement(): Promise<{ besideBar: boolean }>;
  addListener(
    event: 'select',
    listener: (selection: { id: string; anchor: ScreenRect }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'placement',
    listener: (placement: { besideBar: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The page's actions beside the iOS app's system tab bar
 * (ios/App/App/PageActionsPlugin.swift). Its setters answer nothing, so a
 * call costs one message and no promise.
 */
export const nativePageActions =
  registerPlugin<PageActionsPlugin>('PageActions');

/** The page actions read from their web buttons, which a tap clicks. */
export interface PageActions {
  actions: NativePageAction[];
  /** The button, or menu item, each id a tap reports stands for. */
  targets: Map<string, HTMLElement>;
}

/**
 * The page actions rendered in `container` (AppPageActions), in the order
 * they show. Their buttons say what they show: an SF Symbol, text, and
 * whether they are highlighted (BaseButton). A button with a menu of its own
 * names it with `aria-controls`, rendered beside it. `idOf` names each button
 * and menu item.
 */
export function readPageActions(
  container: Element,
  idOf: (element: HTMLElement) => string,
): PageActions {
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
  const targets = new Map<string, HTMLElement>();
  const register = (element: HTMLElement) => {
    const id = idOf(element);
    targets.set(id, element);
    return id;
  };
  const actions = ordered.flatMap((group) =>
    Array.from(group.querySelectorAll('button'))
      .filter((button) => !button.closest('[role="menu"]'))
      .map((button) => ({
        ...describeButton(button, register(button), isTrailing(group)),
        menu: readButtonMenu(button, container, register),
      })),
  );
  return { actions, targets };
}

function describeButton(
  button: HTMLButtonElement,
  id: string,
  trailing: boolean,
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
    compactSymbol: button.dataset.compactSymbol,
    highlighted: 'highlighted' in button.dataset,
    disabled: button.disabled,
    trailing,
  };
}

/**
 * The menu `button` opens, where one is rendered for it in `container` and
 * the system's menu can show all of it. Any other opens as the web's would,
 * on a tap on the button.
 */
function readButtonMenu(
  button: HTMLButtonElement,
  container: Element,
  register: (element: HTMLElement) => string,
): NativeMenuSection[] | undefined {
  const menuId = button.getAttribute('aria-controls');
  if (button.getAttribute('aria-haspopup') !== 'menu' || !menuId) {
    return undefined;
  }
  const menu = container.querySelector(`#${CSS.escape(menuId)}`);
  if (!menu) return undefined;
  const sections = toNativeSections(readMenuEntries(menu), register);
  return sections && sections.length > 0 ? sections : undefined;
}
