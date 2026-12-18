import { shallowRef, type Component, type InjectionKey, type Ref } from 'vue';
import type { PluginListenerHandle } from '@capacitor/core';
import { clientPlatform } from '@/api/platform';

/*
 * The iOS app shows a web menu (BaseMenu) as the system's own menu wherever
 * all it holds has a place in one: items with a label, an SF Symbol, a
 * description or value, a checkmark; dividers; submenus. The menu's content
 * is rendered out of sight and read from there, and the item the user picks
 * there is clicked, so it runs the same handler a tap on the web would.
 * Anything else, such as a time field or a heading, keeps the web menu.
 *
 * An item with a menu (useLongPress) opens it from a hold the system tracks
 * itself: the item lifts, the system's haptic plays, and the menu shows
 * beneath it, with no title since the item shows what it is about. WebKit
 * gives that hold to links only, so such an item holds an empty link spread
 * over it (BaseContextMenuArea), and the system asks for its menu here.
 */

/** Set while a menu's content renders for the system's menu, not on screen. */
export const NATIVE_MENU_KEY: InjectionKey<Readonly<Ref<boolean>>> =
  Symbol('NativeMenu');

/** The SF Symbol an icon stands for in the iOS app (src/common/utils/iosIcons.ts). */
export function sfSymbolOf(icon: Component | undefined): string | undefined {
  const symbol: unknown = (icon as { sfSymbol?: unknown } | undefined)
    ?.sfSymbol;
  return typeof symbol === 'string' ? symbol : undefined;
}

// ─── Reading a menu ──────────────────────────────────────────────────────────

interface EntryDetails {
  title: string;
  subtitle?: string;
  symbol?: string;
  disabled: boolean;
  /** False where the system's menu cannot show it as the web does. */
  representable: boolean;
}

/** What a menu holds, as BaseMenuButton, BaseSubmenu and BaseMenuDivider mark it. */
export type MenuEntry<Target> =
  | (EntryDetails & {
      kind: 'item';
      target: Target;
      /** Undefined for an item that is not a choice. */
      checked?: boolean;
      destructive: boolean;
    })
  | (EntryDetails & { kind: 'submenu'; entries: MenuEntry<Target>[] })
  | { kind: 'separator' }
  | { kind: 'unsupported' };

const INTERACTIVE =
  'a[href], button, input, select, textarea, [tabindex], [role="button"], [contenteditable]';

function hasOwnText(element: Element): boolean {
  return Array.from(element.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim(),
  );
}

function textOf(element: Element, selector: string): string | undefined {
  const text = element.querySelector(selector)?.textContent?.trim();
  return text || undefined;
}

function itemDetails(item: HTMLElement): EntryDetails {
  const title = textOf(item, '[data-menu-label]') ?? '';
  return {
    title,
    subtitle:
      textOf(item, '[data-menu-description]') ??
      textOf(item, '[data-menu-value]'),
    symbol: item.dataset.sfSymbol,
    disabled: item.matches(':disabled'),
    representable:
      !!title &&
      !('menuCustomIcon' in item.dataset) &&
      !item.querySelector('input, select, textarea'),
  };
}

function readElement(element: Element): MenuEntry<HTMLElement>[] {
  // Left out with v-show.
  if (element instanceof HTMLElement && element.style.display === 'none') {
    return [];
  }
  if (element.matches('[data-menu-submenu]')) {
    const trigger = element.querySelector<HTMLElement>(
      ':scope > [data-menu-item]',
    );
    const children = element.querySelector(':scope > [data-menu-children]');
    if (!trigger || !children) return [{ kind: 'unsupported' }];
    return [
      {
        kind: 'submenu',
        ...itemDetails(trigger),
        entries: readMenuEntries(children),
      },
    ];
  }
  if (element instanceof HTMLElement && element.matches('[data-menu-item]')) {
    const role = element.getAttribute('role');
    return [
      {
        kind: 'item',
        ...itemDetails(element),
        target: element,
        checked:
          role === 'menuitemradio'
            ? element.getAttribute('aria-checked') === 'true'
            : undefined,
        destructive: 'menuDanger' in element.dataset,
      },
    ];
  }
  if (element.matches('[role="separator"]')) return [{ kind: 'separator' }];
  if (element.matches(INTERACTIVE)) return [{ kind: 'unsupported' }];
  // A wrapper, such as a component's root around its items.
  return readMenuEntries(element);
}

/** The entries of a menu's content, in the order they show. */
export function readMenuEntries(container: Element): MenuEntry<HTMLElement>[] {
  if (hasOwnText(container)) return [{ kind: 'unsupported' }];
  return Array.from(container.children).flatMap(readElement);
}

// ─── The system's menu ───────────────────────────────────────────────────────

export interface NativeMenuAction {
  id: string;
  title: string;
  subtitle?: string;
  symbol?: string;
  checked?: boolean;
  disabled?: boolean;
  destructive?: boolean;
}

export interface NativeSubmenu {
  title: string;
  subtitle?: string;
  symbol?: string;
  sections: NativeMenuSection[];
}

/** Items between two dividers. */
export type NativeMenuSection = (NativeMenuAction | NativeSubmenu)[];

/**
 * The sections the system's menu shows for `entries`, or null where something
 * in them has no place there. `register` names each item's target with the id
 * its action reports when picked.
 */
export function toNativeSections<Target>(
  entries: MenuEntry<Target>[],
  register: (target: Target) => string,
): NativeMenuSection[] | null {
  const sections: NativeMenuSection[] = [[]];
  for (const entry of entries) {
    if (entry.kind === 'unsupported') return null;
    if (entry.kind === 'separator') {
      sections.push([]);
      continue;
    }
    if (!entry.representable) return null;
    const node = toNativeNode(entry, register);
    if (!node) return null;
    sections.at(-1)!.push(node);
  }
  return sections.filter((section) => section.length > 0);
}

function toNativeNode<Target>(
  entry: Extract<MenuEntry<Target>, { kind: 'item' | 'submenu' }>,
  register: (target: Target) => string,
): NativeMenuAction | NativeSubmenu | null {
  const { title, subtitle, symbol } = entry;
  if (entry.kind === 'item') {
    return {
      id: register(entry.target),
      title,
      subtitle,
      symbol,
      checked: entry.checked,
      disabled: entry.disabled,
      destructive: entry.destructive,
    };
  }
  const sections = toNativeSections(entry.entries, register);
  if (!sections) return null;
  // A system submenu cannot be disabled; an empty or disabled one shows as
  // an item nothing can pick.
  if (entry.disabled || sections.length === 0) {
    return { id: '', title, subtitle, symbol, disabled: true };
  }
  return { title, subtitle, symbol, sections };
}

/** A menu read for the system's, with the elements its actions click. */
export interface NativeMenuContent {
  sections: NativeMenuSection[];
  targets: Map<string, HTMLElement>;
}

/** The system's menu for the content rendered in `root`, or null. */
export function describeNativeMenu(root: Element): NativeMenuContent | null {
  const targets = new Map<string, HTMLElement>();
  const sections = toNativeSections(readMenuEntries(root), (target) => {
    const id = String(targets.size + 1);
    targets.set(id, target);
    return id;
  });
  if (!sections || sections.length === 0) return null;
  return { sections, targets };
}

// ─── Showing it ──────────────────────────────────────────────────────────────

/** A box in the web view, in its points. */
export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How the menu of a held item ended. */
interface ContextMenuOutcome {
  picked?: string;
  /** The lifted item was tapped, to open it. */
  committed?: boolean;
}

interface MenuPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  show(options: {
    title?: string;
    anchor: ScreenRect;
    sections: NativeMenuSection[];
  }): Promise<{ picked?: string }>;
  /**
   * Gives the system the menu of the item it lifts, and where the item is, for
   * the preview above the menu; resolves once the menu ended.
   */
  answerContextMenu(options: {
    request: string;
    sections: NativeMenuSection[];
    item: ScreenRect;
  }): Promise<ContextMenuOutcome>;
  /** The hold has no menu the system can show. */
  declineContextMenu(options: { request: string }): Promise<void>;
  dismiss(): void;
  addListener(
    event: 'contextMenuRequest',
    listener: (event: { request: string }) => void,
  ): Promise<PluginListenerHandle>;
}

let plugin: MenuPlugin | null = null;
/**
 * What was pressed last, which a menu opening now most likely belongs to, and
 * where it is when the system draws it rather than the web.
 */
let lastPress: {
  target: Element;
  at: number;
  x: number;
  y: number;
  rect?: ScreenRect;
} | null = null;
/** How long after a press a menu opening still belongs to it, in ms. */
const PRESS_WINDOW_MS = 1000;

// Native code of the app itself (ios/App/App/MenuPlugin.swift), from iOS 17.4
// on. Capacitor is loaded only in the app, so the web bundle does without it;
// a menu opened before it answers is the web's.
if (clientPlatform === 'ios') {
  void import('@capacitor/core').then(async ({ registerPlugin }) => {
    const menus = registerPlugin<MenuPlugin>('Menu');
    const { available } = await menus.isAvailable();
    if (!available) return;
    window.addEventListener(
      'pointerdown',
      (event) => {
        if (event.target instanceof Element) {
          lastPress = {
            target: event.target,
            at: event.timeStamp,
            x: event.clientX,
            y: event.clientY,
          };
        }
      },
      { capture: true, passive: true },
    );
    await menus.addListener('contextMenuRequest', ({ request }) =>
      openHeldItemMenu(menus, request),
    );
    plugin = menus;
    systemContextMenus.value = true;
  });
}

export function canShowNativeMenus(): boolean {
  return plugin !== null;
}

const systemContextMenus = shallowRef(false);

/**
 * Whether items open their menu from the system's hold (BaseContextMenuArea)
 * rather than the web's. Reactive, as the app learns it shortly after start.
 */
export function usesSystemContextMenus(): boolean {
  return systemContextMenus.value;
}

// ─── Held items ──────────────────────────────────────────────────────────────

/** The link an item holds for the system's hold (BaseContextMenuArea). */
const CONTEXT_MENU_AREA = '[data-context-menu-area]';

/** A hold the system asked a menu for, until the item's menu claims it. */
interface ContextMenuRequest {
  id: string;
  area: HTMLElement;
}

let pendingRequest: ContextMenuRequest | null = null;

/**
 * How long the item's menu has to claim a hold. A menu that has no place in
 * the system's claims none and opens as the web's, so the system shows none.
 */
const CLAIM_WINDOW_MS = 300;

/**
 * Opens the menu of the item held, as a right click on it would
 * (useLongPress), for its BaseMenu to hand to the system in showNativeMenu.
 */
function openHeldItemMenu(menus: MenuPlugin, id: string) {
  const press = recentPress();
  const area = press?.target.closest<HTMLElement>(CONTEXT_MENU_AREA);
  if (!press || !area) {
    void menus.declineContextMenu({ request: id });
    return;
  }

  const request: ContextMenuRequest = { id, area };
  pendingRequest = request;
  area.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: press.x,
      clientY: press.y,
    }),
  );

  setTimeout(() => {
    if (pendingRequest !== request) return;
    pendingRequest = null;
    void menus.declineContextMenu({ request: id });
  }, CLAIM_WINDOW_MS);
}

function claimContextMenuRequest(): ContextMenuRequest | null {
  const request = pendingRequest;
  pendingRequest = null;
  return request;
}

/** The menu for a held item, beneath it; a tap on the item opens it. */
async function answerContextMenu(
  menus: MenuPlugin,
  request: ContextMenuRequest,
  sections: NativeMenuSection[],
): Promise<string | undefined> {
  const { picked, committed } = await menus.answerContextMenu({
    request: request.id,
    sections,
    item: screenRect(request.area),
  });
  if (committed && request.area.isConnected) request.area.click();
  return picked;
}

/**
 * Records a press on a control the system draws for `target`, at `rect`, so a
 * menu it opens comes from there (src/shell/utils/nativePageActions.ts).
 */
export function notePressOnNativeControl(target: Element, rect: ScreenRect) {
  lastPress = {
    target,
    at: performance.now(),
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
    rect,
  };
}

function recentPress() {
  return lastPress &&
    lastPress.target.isConnected &&
    performance.now() - lastPress.at < PRESS_WINDOW_MS
    ? lastPress
    : null;
}

/** The element a menu opening now belongs to: the control pressed, or focused. */
function anchorElement(): Element | null {
  const element =
    recentPress()?.target ??
    (document.activeElement !== document.body ? document.activeElement : null);
  return element?.closest(INTERACTIVE) ?? element;
}

/** Where `element` is on screen, in the web view's points. */
function screenRect(element: Element | null): ScreenRect {
  const viewport = window.visualViewport;
  const offsetX = viewport?.offsetLeft ?? 0;
  const offsetY = viewport?.offsetTop ?? 0;
  if (!element) {
    // Nothing to open from: the middle of the screen.
    return {
      x: (viewport?.width ?? window.innerWidth) / 2,
      y: (viewport?.height ?? window.innerHeight) / 2,
      width: 0,
      height: 0,
    };
  }
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left - offsetX,
    y: rect.top - offsetY,
    width: rect.width,
    height: rect.height,
  };
}

export interface NativeMenuSession {
  /** The id of the action picked, or null when the menu was dismissed. */
  picked: Promise<string | null>;
  /** Closes the menu, unless another one has replaced it already. */
  dismiss: () => void;
}

let currentSession: NativeMenuSession | null = null;

/**
 * Opens the system's menu: beneath the item the system lifts when it was
 * held, otherwise from the control the user just pressed.
 */
export function showNativeMenu(
  content: NativeMenuContent,
  title?: string,
): NativeMenuSession {
  const menus = plugin;
  if (!menus) {
    return { picked: Promise.resolve(null), dismiss: () => {} };
  }
  const request = claimContextMenuRequest();
  const picked = request
    ? answerContextMenu(menus, request, content.sections)
    : menus
        .show({
          title,
          anchor: recentPress()?.rect ?? screenRect(anchorElement()),
          sections: content.sections,
        })
        .then((outcome) => outcome.picked);
  const session: NativeMenuSession = {
    picked: picked
      .then((id) => id ?? null)
      .catch(() => null)
      .finally(() => {
        if (currentSession === session) currentSession = null;
      }),
    dismiss: () => {
      if (currentSession === session) menus.dismiss();
    },
  };
  currentSession = session;
  return session;
}
