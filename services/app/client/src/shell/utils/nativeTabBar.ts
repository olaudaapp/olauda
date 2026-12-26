import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** A tab of the iOS app's system tab bar. */
export interface NativeTab {
  id: string;
  title: string;
  /** SF Symbols or the app's own images, the first one found is shown. */
  symbols: string[];
  selectedSymbols: string[];
}

/** Where the bar shows on screen. */
export interface NativeTabBarPlace {
  /**
   * At the bottom, at the side on an iPhone Duo, or at the top, in the middle
   * of the header, on an iPad.
   */
  edge: 'bottom' | 'side' | 'top';
  /** How far it reaches up from the bottom edge, in px. */
  height: number;
  /** How wide it is at the top, in px. */
  width: number;
  /** How far below the status bar it is centred at the top, in px. */
  center: number;
}

interface TabBarPlugin {
  setTabs(options: { tabs: NativeTab[]; selected: string | null }): void;
  select(options: { id: string | null }): void;
  setHidden(options: { hidden: boolean; animated: boolean }): void;
  /** Where the bar was when last shown, with no height before that. */
  getPlace(): Promise<NativeTabBarPlace>;
  addListener(
    event: 'select' | 'reselect',
    listener: (tab: { id: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'place',
    listener: (place: NativeTabBarPlace) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The iOS app's system tab bar (ios/App/App/TabBarPlugin.swift). Its methods
 * answer nothing, so a call costs one message and no promise.
 */
export const nativeTabBar = registerPlugin<TabBarPlugin>('TabBar');
