package com.olauda.app;

import android.view.ViewTreeObserver;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the keyboard for a field the page focused by itself (src/common/utils/nativeKeyboard.ts).
 * A WebView opens it only for a tap in the page, which an action from the home screen comes without.
 */
@CapacitorPlugin(name = "Keyboard")
public class KeyboardPlugin extends Plugin {

    @PluginMethod(returnType = PluginMethod.RETURN_NONE)
    public void show(PluginCall call) {
        WebView webView = getBridge().getWebView();
        webView.post(() -> {
            if (webView.hasWindowFocus()) {
                open(webView);
                return;
            }
            // Coming from the home screen, the page can be ready before its window takes input.
            webView.getViewTreeObserver().addOnWindowFocusChangeListener(new ViewTreeObserver.OnWindowFocusChangeListener() {
                @Override
                public void onWindowFocusChanged(boolean hasFocus) {
                    if (!hasFocus) return;
                    webView.getViewTreeObserver().removeOnWindowFocusChangeListener(this);
                    webView.post(() -> open(webView));
                }
            });
        });
    }

    private void open(WebView webView) {
        webView.requestFocus();
        WindowCompat.getInsetsController(getActivity().getWindow(), webView).show(WindowInsetsCompat.Type.ime());
    }
}
