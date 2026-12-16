import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { SystemSwipePhase } from '@/common/composables/useSystemNavigationTransition';

interface SwipeBackPlugin {
  setEnabled(options: { enabled: boolean }): void;
  /** The swipe began or ended, whether it stepped back or was let go. */
  addListener(
    event: 'swipe',
    listener: (swipe: { phase: SystemSwipePhase }) => void,
  ): Promise<PluginListenerHandle>;
}

/**
 * The iOS web view's own swipe back from the screen's edge
 * (ios/App/App/SwipeBackPlugin.swift). Its setter answers nothing, so a call
 * costs one message and no promise.
 */
export const nativeSwipeBack = registerPlugin<SwipeBackPlugin>('SwipeBack');
