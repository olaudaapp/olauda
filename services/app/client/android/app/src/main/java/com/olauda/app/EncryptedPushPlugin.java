package com.olauda.app;

import android.Manifest;
import android.app.NotificationManager;
import android.os.Build;
import android.security.keystore.KeyProperties;
import android.security.keystore.KeyProtection;
import android.util.Base64;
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
import javax.crypto.spec.SecretKeySpec;

@CapacitorPlugin(name = "EncryptedPush", permissions = {
    @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public class EncryptedPushPlugin extends Plugin {
    static final String KEY = "olauda.push.v1";
    private static volatile WeakReference<EncryptedPushPlugin> active = new WeakReference<>(null);

    @Override
    public void load() {
        active = new WeakReference<>(this);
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
        try {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            store.deleteEntry(KEY);
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot remove notification key");
        }
    }
}
