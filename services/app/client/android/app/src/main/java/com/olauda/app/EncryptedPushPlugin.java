package com.olauda.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.security.keystore.KeyProperties;
import android.security.keystore.KeyProtection;
import android.util.Base64;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.lang.ref.WeakReference;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.List;
import javax.crypto.spec.SecretKeySpec;

@CapacitorPlugin(name = "EncryptedPush", permissions = {
    @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public class EncryptedPushPlugin extends Plugin {
    static final String KEY = "olauda.push.v1";
    static final String ACTION_OPEN = "com.olauda.app.OPEN_NOTIFICATION";
    static final String EXTRA_TARGET = "target";
    /** A group's conversation shortcut (PushService.fromGroup), which opens the group. */
    static final String ACTION_OPEN_GROUP = "com.olauda.app.OPEN_GROUP";
    static final String EXTRA_GROUP = "group";
    static final String GROUP_SHORTCUT_PREFIX = "group-";
    private static volatile WeakReference<EncryptedPushPlugin> active = new WeakReference<>(null);

    @Override
    public void load() {
        active = new WeakReference<>(this);
        opened(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        opened(intent);
    }

    /**
     * A tap on a notification (PushService). Retained until the web app listens,
     * which on a cold start comes later. Reopening the app from the recent apps
     * delivers the same intent again, which must not open the target again.
     */
    private void opened(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        JSObject data = new JSObject();
        if (ACTION_OPEN.equals(intent.getAction())) {
            Bundle target = intent.getBundleExtra(EXTRA_TARGET);
            intent.removeExtra(EXTRA_TARGET);
            if (target == null) return;
            for (String key : target.keySet()) data.put(key, target.getString(key));
        } else if (ACTION_OPEN_GROUP.equals(intent.getAction())) {
            String group = intent.getStringExtra(EXTRA_GROUP);
            intent.removeExtra(EXTRA_GROUP);
            if (group == null) return;
            data.put("view", "group").put("group", group);
        } else {
            return;
        }
        notifyListeners("opened", data, true);
    }

    static void tokenChanged() {
        EncryptedPushPlugin plugin = active.get();
        if (plugin != null) plugin.notifyListeners("tokenChanged", new JSObject());
    }

    @PluginMethod
    public void token(PluginCall call) {
        if (FirebaseApp.getApps(getContext()).isEmpty()) {
            call.reject("Firebase is not configured");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT) {
            requestPermissionForAlias("notifications", call, "permissionResult");
            return;
        }
        permissionResult(call);
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        if (!getContext().getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            call.resolve(new JSObject().put("token", JSObject.NULL));
            return;
        }
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(result -> {
            if (result.isSuccessful()) {
                call.resolve(new JSObject().put("token", result.getResult()));
            } else {
                call.reject("FCM registration failed");
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            byte[] bytes = Base64.decode(call.getString("key"), Base64.NO_WRAP);
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            store.setEntry(KEY, new KeyStore.SecretKeyEntry(new SecretKeySpec(bytes, "AES")),
                new KeyProtection.Builder(KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build());
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot install notification key");
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        getContext().getSystemService(NotificationManager.class).cancelAll();
        removeGroupShortcuts();
        try {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            store.deleteEntry(KEY);
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot remove notification key");
        }
    }

    /** The groups notifications named leave with the account, the app's own quick actions stay. */
    private void removeGroupShortcuts() {
        List<String> groups = new ArrayList<>();
        int kinds = ShortcutManagerCompat.FLAG_MATCH_DYNAMIC | ShortcutManagerCompat.FLAG_MATCH_CACHED;
        for (ShortcutInfoCompat shortcut : ShortcutManagerCompat.getShortcuts(getContext(), kinds)) {
            if (shortcut.getId().startsWith(GROUP_SHORTCUT_PREFIX)) groups.add(shortcut.getId());
        }
        if (!groups.isEmpty()) ShortcutManagerCompat.removeLongLivedShortcuts(getContext(), groups);
    }
}
