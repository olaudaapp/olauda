package com.olauda.app;

import android.view.View;
import androidx.core.view.HapticFeedbackConstantsCompat;
import androidx.core.view.ViewCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Plays the system's haptic feedback for what the user just did (src/common/utils/haptics.ts):
 * the effects Android plays for its own controls, tuned to each device's motor, rather than a
 * vibration of fixed length. They follow the user's touch feedback setting, so the app needs no
 * permission to vibrate. Before Android 14, AndroidX plays the nearest older effect.
 */
@CapacitorPlugin(name = "Haptics")
public class HapticsPlugin extends Plugin {

    /** Android plays its feedback without delay; only iOS readies it (HapticsPlugin.swift). */
    @PluginMethod(returnType = PluginMethod.RETURN_NONE)
    public void prepare(PluginCall call) {}

    @PluginMethod(returnType = PluginMethod.RETURN_NONE)
    public void perform(PluginCall call) {
        int feedback = feedbackConstant(call.getString("feedback", ""));
        View webView = getBridge().getWebView();
        webView.post(() -> ViewCompat.performHapticFeedback(webView, feedback));
    }

    /** What the user should feel, as the web app names it (`HapticFeedback`). */
    private static int feedbackConstant(String feedback) {
        return switch (feedback) {
            case "selection" -> HapticFeedbackConstantsCompat.SEGMENT_TICK;
            case "toggleOn" -> HapticFeedbackConstantsCompat.TOGGLE_ON;
            case "toggleOff" -> HapticFeedbackConstantsCompat.TOGGLE_OFF;
            case "thresholdActivate" -> HapticFeedbackConstantsCompat.GESTURE_THRESHOLD_ACTIVATE;
            case "thresholdDeactivate" -> HapticFeedbackConstantsCompat.GESTURE_THRESHOLD_DEACTIVATE;
            case "longPress" -> HapticFeedbackConstantsCompat.LONG_PRESS;
            case "dragStart" -> HapticFeedbackConstantsCompat.DRAG_START;
            case "success" -> HapticFeedbackConstantsCompat.CONFIRM;
            case "error" -> HapticFeedbackConstantsCompat.REJECT;
            default -> HapticFeedbackConstantsCompat.NO_HAPTICS;
        };
    }
}
