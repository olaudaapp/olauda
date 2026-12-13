package com.olauda.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Iterator;
import java.util.Objects;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

public class PushService extends FirebaseMessagingService {
    private static final String CHANNEL = "updates";
    private static final int NONCE_BYTES = 12;

    @Override
    public void onNewToken(String token) {
        EncryptedPushPlugin.tokenChanged();
    }

    @Override
    public void onMessageReceived(RemoteMessage message) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        String sealed = message.getData().get("sealed");
        if (sealed == null || !manager.areNotificationsEnabled()) return;

        try {
            byte[] bytes = Base64.decode(sealed, Base64.NO_WRAP);
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, store.getKey(EncryptedPushPlugin.KEY, null),
                new GCMParameterSpec(128, bytes, 0, NONCE_BYTES));
            byte[] plain = cipher.doFinal(bytes, NONCE_BYTES, bytes.length - NONCE_BYTES);
            JSONObject alert = new JSONObject(new String(plain, StandardCharsets.UTF_8));
            display(manager, message.getMessageId(), alert.getString("title"), alert.getString("body"),
                target(alert.optJSONObject("target")));
        } catch (Exception ignored) {
            // An unauthenticated message or one for a previous sign-in must stay invisible.
        }
    }

    /** Where a tap leads (EncryptedPushPlugin.opened); null for platform announcements. */
    private static Bundle target(JSONObject target) {
        if (target == null) return null;
        Bundle bundle = new Bundle();
        for (Iterator<String> keys = target.keys(); keys.hasNext(); ) {
            String key = keys.next();
            bundle.putString(key, target.optString(key));
        }
        return bundle;
    }

    private void display(NotificationManager manager, String id, String title, String body, Bundle target) {
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(
                CHANNEL, getString(R.string.app_name), NotificationManager.IMPORTANCE_DEFAULT));
        }
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setDefaults(NotificationCompat.DEFAULT_ALL);
        Intent intent = new Intent(this, MainActivity.class)
            .setAction(EncryptedPushPlugin.ACTION_OPEN)
            .putExtra(EncryptedPushPlugin.EXTRA_TARGET, target);
        // Extras do not tell pending intents apart: each notification needs a
        // request code of its own, or every tap opens the newest one's target.
        PendingIntent open = PendingIntent.getActivity(this, Objects.hashCode(id), intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        manager.notify(id, 1, builder.setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).setContentIntent(open).build());
    }
}
