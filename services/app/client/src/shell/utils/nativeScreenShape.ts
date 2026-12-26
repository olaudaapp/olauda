import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** What of the screen's shape pages lay themselves out by, in px. */
interface ScreenShape {
  /**
   * How far from the edges the screen's rounded corner is centred, where the
   * header stands in it, or 0.
   */
  cornerCenter: number;
  /** The room an iPad window's own buttons take at the start of the header. */
  windowControlsWidth: number;
  /** How far from the left a hinge runs down the screen, if one does. */
  hingeCenter?: number;
  /** The room to keep on either side of the hinge, while it is bent. */
  hingeClearance: number;
}

interface ScreenShapePlugin {
  getShape(): Promise<ScreenShape>;
  addListener(
    event: 'change',
    listener: (shape: ScreenShape) => void,
  ): Promise<PluginListenerHandle>;
}

const screenShape = registerPlugin<ScreenShapePlugin>('ScreenShape');

function publish({
  cornerCenter,
  windowControlsWidth,
  hingeCenter,
  hingeClearance,
}: ScreenShape) {
  const { style } = document.documentElement;
  style.setProperty('--screen-corner-center', `${cornerCenter}px`);
  style.setProperty('--window-controls-width', `${windowControlsWidth}px`);
  style.setProperty('--split-clearance', `${hingeClearance}px`);
  if (hingeCenter === undefined) {
    style.removeProperty('--split-list-width');
    style.removeProperty('--split-detail-width');
    return;
  }
  // The page starts at the safe area, the hinge counts from the screen's edge.
  const listWidth = `(${hingeCenter}px - env(safe-area-inset-left, 0px))`;
  style.setProperty('--split-list-width', `calc${listWidth}`);
  style.setProperty('--split-detail-width', `calc(100% - ${listWidth})`);
}

/**
 * Publishes the screen's shape as CSS variables: the header centres what it
 * starts with on the screen's corner or clears a window's buttons, and a split
 * view divides along the hinge (ios/App/App/ScreenShapePlugin.swift).
 */
export async function followScreenShape(): Promise<void> {
  await screenShape.addListener('change', publish);
  publish(await screenShape.getShape());
}
