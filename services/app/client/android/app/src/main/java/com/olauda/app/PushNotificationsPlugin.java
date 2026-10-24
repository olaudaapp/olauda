package com.olauda.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;

/**
 * Registers the app for push notifications and opens what a tapped one is about
 * (src/modules/notifications/utils/pushDevice.ts). Every notification arrives encrypted for this
 * device; the messaging service decrypts and shows it (MessagingService.java) with the key this
 * plugin makes (NotificationKey.java).
 */
@CapacitorPlugin(
    name = "PushNotifications",
    permissions = @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = PushNotificationsPlugin.PERMISSION)
)
public class PushNotificationsPlugin extends Plugin {

    /** What a notification's tap opens the app with (MessagingService.java). */
    static final String ACTION_OPEN = "com.olauda.app.OPEN_NOTIFICATION";
    static final String EXTRA_TARGET = "com.olauda.app.NOTIFICATION_TARGET";
    static final String PERMISSION = "notifications";

    /** The Keystore and Firebase take a moment; neither may hold up the web view. */
    private final ExecutorService background = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        MessagingService.createChannels(getContext());
        openTarget(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        openTarget(intent);
    }

    @Override
    protected void handleOnDestroy() {
        background.shutdown();
    }

    /** Kept until the web app listens, as when the tap launched the app. */
    private void openTarget(Intent intent) {
        if (intent == null || !ACTION_OPEN.equals(intent.getAction())) return;
        String target = intent.getStringExtra(EXTRA_TARGET);
        // Handled once, not again when the activity is recreated.
        intent.setAction(null);
        intent.removeExtra(EXTRA_TARGET);
        if (target == null) return;

        try {
            JSObject event = new JSObject();
            event.put("target", new JSObject(target));
            notifyListeners("notificationOpened", event, true);
        } catch (JSONException e) {
            Logger.warn("PushNotifications", "A notification named no readable target");
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        resolvePermission(call);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState(PERMISSION) == PermissionState.GRANTED) {
            resolvePermission(call);
            return;
        }
        requestPermissionForAlias(PERMISSION, call, "permissionAnswered");
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        resolvePermission(call);
    }

    /**
     * Before Android 13 the app may always show notifications unless the user turned them off; from
     * then on it asks first, and may ask again until the user declined twice.
     */
    private void resolvePermission(PluginCall call) {
        String permission;
        if (NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            permission = "granted";
        } else if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            (getPermissionState(PERMISSION) == PermissionState.PROMPT ||
                getPermissionState(PERMISSION) == PermissionState.PROMPT_WITH_RATIONALE)
        ) {
            permission = "prompt";
        } else {
            permission = "denied";
        }
        JSObject result = new JSObject();
        result.put("permission", permission);
        call.resolve(result);
    }

    @PluginMethod
    public void register(PluginCall call) {
        if (FirebaseApp.getApps(getContext()).isEmpty()) {
            call.unavailable("This build has no google-services.json.");
            return;
        }
        FirebaseMessaging
            .getInstance()
            .getToken()
            .addOnCompleteListener(background, (task) -> {
                if (!task.isSuccessful()) {
                    call.reject("The app could not register", task.getException());
                    return;
                }
                try {
                    NotificationKey key = NotificationKey.storedOrNew(getContext());
                    JSObject registration = new JSObject();
                    registration.put("service", "fcm");
                    registration.put("token", task.getResult());
                    registration.put("publicKey", base64Url(key.publicKey));
                    registration.put("authSecret", base64Url(key.authSecret));
                    call.resolve(registration);
                } catch (GeneralSecurityException | IOException e) {
                    call.reject("The notification key could not be stored", e);
                }
            });
    }

    /**
     * Forgets the key and the token, so nothing sent to this device can be read or reach it, and
     * removes what the account that signed out was told.
     */
    @PluginMethod
    public void unregister(PluginCall call) {
        background.execute(() -> {
            NotificationKey.delete(getContext());
            NotificationManagerCompat.from(getContext()).cancelAll();
            if (!FirebaseApp.getApps(getContext()).isEmpty()) {
                FirebaseMessaging.getInstance().deleteToken();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String app = getContext().getPackageName();
        Intent settings = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, app)
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", app, null));
        getActivity().startActivity(settings);
        call.resolve();
    }

    private static String base64Url(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }
}
