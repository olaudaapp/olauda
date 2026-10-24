package com.olauda.app;

import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResultLauncher;
import androidx.browser.auth.AuthTabIntent;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens a page of the authorization server in the system's browser for signing in and hands back
 * the link it returns to: a sign-in's code, or the outcome of an account action
 * (src/api/nativeSession.ts).
 *
 * <p>An Auth Tab takes the app's own https link straight back, verified against the domain's
 * assetlinks.json, without asking whether to open the app. A browser without Auth Tabs shows the
 * page in a Custom Tab, and the link arrives as an App Link.
 */
@CapacitorPlugin(name = "AuthSession")
public class AuthSessionPlugin extends Plugin {

    private ActivityResultLauncher<Intent> authTab;
    private PluginCall pendingCall;
    private String callbackHost;
    private String callbackPath;
    /** The page is in a Custom Tab, whose link arrives as an App Link. */
    private boolean awaitingAppLink;
    /** Set once the Custom Tab covered the app, so coming back without the link means it was closed. */
    private boolean customTabShown;

    @Override
    public void load() {
        // Registered before the activity starts, as the Activity Result API requires.
        authTab = AuthTabIntent.registerActivityResultLauncher(getActivity(), this::onAuthTabResult);
    }

    @PluginMethod
    public void start(PluginCall call) {
        String url = call.getString("url");
        String host = call.getString("host");
        String path = call.getString("path");
        if (url == null || host == null || path == null) {
            call.reject("url, host and path are required");
            return;
        }

        // A browser still open belongs to a request the app gave up on.
        finish(null);
        pendingCall = call;
        callbackHost = host;
        callbackPath = path;

        Uri page = Uri.parse(url);
        String browser = CustomTabsClient.getPackageName(getContext(), null);
        if (browser != null && CustomTabsClient.isAuthTabSupported(getContext(), browser)) {
            new AuthTabIntent.Builder().build().launch(authTab, page, host, path);
        } else {
            awaitingAppLink = true;
            new CustomTabsIntent.Builder().build().launchUrl(getActivity(), page);
        }
    }

    private void onAuthTabResult(AuthTabIntent.AuthResult result) {
        if (result.resultCode == AuthTabIntent.RESULT_VERIFICATION_FAILED
            || result.resultCode == AuthTabIntent.RESULT_VERIFICATION_TIMED_OUT) {
            // The domain does not vouch for this build's signature (assetlinks.json).
            Logger.warn("AuthSession", "The app link could not be verified: " + result.resultCode);
        }
        finish(result.resultCode == AuthTabIntent.RESULT_OK ? result.resultUri : null);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri link = intent.getData();
        if (pendingCall != null && link != null && isCallback(link)) {
            finish(link);
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (awaitingAppLink) customTabShown = true;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // The App Link arrives before the app resumes, so a Custom Tab that
        // returns without it was closed. An Auth Tab reports its own result.
        if (customTabShown) finish(null);
    }

    private boolean isCallback(Uri link) {
        return "https".equals(link.getScheme())
            && callbackHost.equals(link.getHost())
            && callbackPath.equals(link.getPath());
    }

    private void finish(Uri link) {
        awaitingAppLink = false;
        customTabShown = false;
        PluginCall call = pendingCall;
        if (call == null) return;
        pendingCall = null;

        JSObject result = new JSObject();
        result.put("url", link == null ? JSObject.NULL : link.toString());
        call.resolve(result);
    }
}
