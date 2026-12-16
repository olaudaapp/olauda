import { registerPlugin } from '@capacitor/core';

interface SwipeBackPlugin {
  setEnabled(options: { enabled: boolean }): void;
}

/**
 * The iOS web view's own swipe back from the screen's edge
 * (ios/App/App/SwipeBackPlugin.swift). Its setter answers nothing, so a call
 * costs one message and no promise.
 */
export const nativeSwipeBack = registerPlugin<SwipeBackPlugin>('SwipeBack');
