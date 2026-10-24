package com.olauda.app;

import android.Manifest;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Shows the notifications the API sends. They arrive as data messages holding only ciphertext
 * (services/app/server/src/push/fcm.rs), which Google cannot read; this device's key decrypts them
 * (NotificationKey.java). Without the key, as after signing out, nothing is shown.
 */
public class MessagingService extends FirebaseMessagingService {

    private static final String TAG = "Notifications";
    private static final String CHANNEL_ANNOUNCEMENTS = "announcements";
    private static final String CHANNEL_SCHEDULE_CHANGES = "schedule-changes";

    /** One channel per kind, so the system's settings can silence each on its own. */
    static void createChannels(Context context) {
        NotificationManagerCompat.from(context).createNotificationChannelsCompat(
            Arrays.asList(
                new NotificationChannelCompat.Builder(CHANNEL_ANNOUNCEMENTS, NotificationManagerCompat.IMPORTANCE_HIGH)
                    .setName(context.getString(R.string.notification_channel_announcements))
                    .build(),
                new NotificationChannelCompat.Builder(CHANNEL_SCHEDULE_CHANGES, NotificationManagerCompat.IMPORTANCE_HIGH)
                    .setName(context.getString(R.string.notification_channel_schedule_changes))
                    .build()
            )
        );
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        String encrypted = message.getData().get("encrypted");
        NotificationKey key = NotificationKey.stored(this);
        if (encrypted == null || key == null) return;

        JSONObject payload;
        try {
            byte[] ciphertext = Base64.decode(encrypted, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
            byte[] plaintext = NotificationCipher.decrypt(key.privateKey, key.publicKey, key.authSecret, ciphertext);
            payload = new JSONObject(new String(plaintext, StandardCharsets.UTF_8));
        } catch (GeneralSecurityException | JSONException | IllegalArgumentException e) {
            Log.w(TAG, "A notification could not be read: " + e.getMessage());
            return;
        }
        show(payload);
    }

    /** The app registers again with its new token the next time it starts. */
    @Override
    public void onNewToken(@NonNull String token) {}

    private void show(JSONObject payload) {
        JSONObject target = payload.optJSONObject("target");
        if (target == null) return;
        String title = payload.optString("title");
        String body = payload.optString("body");
        String tag = payload.optString("tag");
        String channel = "scheduleChange".equals(target.optString("kind")) ? CHANNEL_SCHEDULE_CHANGES : CHANNEL_ANNOUNCEMENTS;

        Intent open = new Intent(this, MainActivity.class)
            .setAction(PushNotificationsPlugin.ACTION_OPEN)
            .putExtra(PushNotificationsPlugin.EXTRA_TARGET, target.toString())
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        // One per tag, so each notification opens its own target.
        PendingIntent onTap = PendingIntent.getActivity(
            this,
            tag.hashCode(),
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder notification = new NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(onTap);

        createChannels(this);
        NotificationManagerCompat manager = NotificationManagerCompat.from(this);
        boolean allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        if (!allowed || !manager.areNotificationsEnabled()) return;
        try {
            // A later notification with the same tag replaces this one.
            manager.notify(tag, 0, notification.build());
        } catch (SecurityException e) {
            Log.w(TAG, "Notifications are not allowed: " + e.getMessage());
        }
    }
}
