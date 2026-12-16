import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** A tab of the iOS app's system tab bar. */
export interface NativeTab {
  id: string;
  title: string;
  /** SF Symbols or the app's own images, the first one found is shown. */
  symbols: string[];
  selectedSymbols: string[];
}

interface TabBarPlugin {
  setTabs(options: { tabs: NativeTab[]; selected: string | null }): void;
  select(options: { id: string | null }): void;
  setHidden(options: { hidden: boolean; animated: boolean }): void;
  /** How far the bar reached up from the bottom edge when last shown, in px. */
  getFootprint(): Promise<{ height: number }>;
  addListener(
    event: 'select' | 'reselect',
    listener: (tab: { id: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'footprint',
    listener: (footprint: { height: number }) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The iOS app's system tab bar (ios/App/App/TabBarPlugin.swift). Its methods
 * answer nothing, so a call costs one message and no promise.
 */
export const nativeTabBar = registerPlugin<TabBarPlugin>('TabBar');
