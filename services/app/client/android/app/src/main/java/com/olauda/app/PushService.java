package com.olauda.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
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
            display(manager, message.getMessageId(), alert.getString("title"), alert.getString("body"));
        } catch (Exception ignored) {
            // An unauthenticated message or one for a previous sign-in must stay invisible.
        }
    }

    private void display(NotificationManager manager, String id, String title, String body) {
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(
                CHANNEL, getString(R.string.app_name), NotificationManager.IMPORTANCE_DEFAULT));
        }
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setDefaults(NotificationCompat.DEFAULT_ALL);
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        manager.notify(id, 1, builder.setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).setContentIntent(open).build());
    }
}
