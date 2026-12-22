import { isNativeApp } from '@/api/platform';

/**
 * What the user should feel, named for the moment rather than the motor, so
 * each platform plays its own feedback for it: UIKit's feedback generators on
 * iOS, the system's haptic feedback on Android.
 */
export type HapticFeedback =
  /** One step between choices: the tab under a dragged pill, a page turned. */
  | 'selection'
  /** A switch or checkbox turned on. */
  | 'toggleOn'
  /** A switch or checkbox turned off. */
  | 'toggleOff'
  /** A swipe or drag passed the point where letting go acts. */
  | 'thresholdActivate'
  /** A swipe or drag drew back under that point. */
  | 'thresholdDeactivate'
  /** A held finger opened a menu. */
  | 'longPress'
  /** A held finger picked something up to drag it. */
  | 'dragStart'
  /** Something the user sent off was taken: a task created, a report sent. */
  | 'success'
  /** Something the user asked for could not be done. */
  | 'error';

interface HapticsPlugin {
  prepare(options: { feedback: HapticFeedback }): void;
  perform(options: { feedback: HapticFeedback }): void;
}

// Native code of the app itself (ios/App/App/HapticsPlugin.swift,
// android/app/src/main/java/com/olauda/app/HapticsPlugin.java). Its methods
// answer nothing, so a call costs one message and no promise. Capacitor is
// loaded only in the apps, so the web bundle does without it; feedback asked
// for in the moment before it arrives is skipped.
let nativeHaptics: HapticsPlugin | null = null;
if (isNativeApp) {
  void import('@capacitor/core').then(({ registerPlugin }) => {
    nativeHaptics = registerPlugin<HapticsPlugin>('Haptics');
  });
}

/** Browsers know only vibrations of a length, and most ignore them. */
const WEB_VIBRATION_MS = 10;

/** Told apart by their rhythm, which a browser's one short buzz has not. */
const NATIVE_ONLY: ReadonlySet<HapticFeedback> = new Set(['success', 'error']);

/** Plays `feedback` where the device can. */
export function haptic(feedback: HapticFeedback) {
  if (isNativeApp) {
    nativeHaptics?.perform({ feedback });
    return;
  }
  if (NATIVE_ONLY.has(feedback)) return;

  try {
    navigator.vibrate?.(WEB_VIBRATION_MS);
  } catch {
    // Feedback is a nicety; browsers are free to refuse it.
  }
}

/**
 * Readies `feedback` as a gesture that may call for it begins, so it plays on
 * the instant the gesture gets there instead of after the iPhone's Taptic
 * Engine wakes up.
 */
export function prepareHaptic(feedback: HapticFeedback) {
  nativeHaptics?.prepare({ feedback });
}
