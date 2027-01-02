package com.olauda.app;

import android.content.ActivityNotFoundException;
import android.net.Uri;
import android.view.Window;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.view.WindowCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the homepage's pages, such as the help and the terms, over the app instead of leaving it
 * for the browser. It has no methods: the web view asks every plugin about each navigation. Any
 * other link stays Capacitor's to hand over, so it opens in the app that claims it.
 */
@CapacitorPlugin(name = "ExternalLink")
public class ExternalLinkPlugin extends Plugin {

    private static final String HOMEPAGE_HOST = "olauda.com";

    /** {@code true} keeps the web view where it is, {@code null} leaves the decision to Capacitor. */
    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!HOMEPAGE_HOST.equals(url.getHost())) return null;
        try {
            new CustomTabsIntent.Builder()
                .setColorScheme(colorScheme())
                .setShowTitle(true)
                .build()
                .launchUrl(getActivity(), url);
            return true;
        } catch (ActivityNotFoundException e) {
            return null;
        }
    }

    /** The theme chosen in the app, which its system bars follow (useNativeShell.ts). */
    private int colorScheme() {
        Window window = getActivity().getWindow();
        boolean isLight = WindowCompat.getInsetsController(window, window.getDecorView())
            .isAppearanceLightStatusBars();
        return isLight ? CustomTabsIntent.COLOR_SCHEME_LIGHT : CustomTabsIntent.COLOR_SCHEME_DARK;
    }
}
