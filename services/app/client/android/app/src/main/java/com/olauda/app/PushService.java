package com.olauda.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import java.util.Objects;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONException;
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
            Bundle target = target(alert.optJSONObject("target"));
            // The lesson that changed is on a widget as well.
            if (target != null && "schedule".equals(target.getString("view"))) {
                WidgetRefreshJob.schedule(this, true);
            }
            String title = alert.getString("title");
            String group = target == null ? null : target.getString("group");
            // Platform announcements come from Olauda itself and keep its icon.
            Bitmap picture = group == null ? null
                : GroupPicture.load(alert.optString("image", null), title);
            display(manager, message.getMessageId(), title, bodyToday(alert), target, group, picture);
        } catch (Exception ignored) {
            // An unauthenticated message or one for a previous sign-in must stay invisible.
        }
    }

    /**
     * A phone that was off gets a notification days after it was sent, and what was "tomorrow" then
     * is "today" now. `later` has what the text says from a day on (push::lesson_change::Wording);
     * the ISO dates sort as text.
     */
    private static String bodyToday(JSONObject alert) throws JSONException {
        String body = alert.getString("body");
        JSONArray later = alert.optJSONArray("later");
        if (later == null) return body;
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        for (int i = 0; i < later.length(); i++) {
            JSONObject wording = later.getJSONObject(i);
            if (wording.getString("from").compareTo(today) > 0) break;
            body = wording.getString("body");
        }
        return body;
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

    private void display(NotificationManager manager, String id, String title, String body, Bundle target,
                         String group, Bitmap picture) {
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
        builder.setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).setContentIntent(open);
        if (group != null) fromGroup(builder, group, title, body, picture);
        manager.notify(id, 1, builder.build());
    }

    /**
     * A conversation shows the sender's picture in place of the app icon, which becomes a badge
     * on it. The group is the sender. Android (11 and later) takes a notification for a
     * conversation only with a long-lived shortcut for it, which also gives the group a place
     * among the conversations in the system's settings. Earlier versions show the picture beside
     * the text.
     */
    private void fromGroup(NotificationCompat.Builder builder, String group, String title, String body,
                           Bitmap picture) {
        IconCompat icon = IconCompat.createWithBitmap(picture);
        Person sender = new Person.Builder().setKey(group).setName(title).setIcon(icon).build();
        if (Build.VERSION.SDK_INT >= 30) {
            String shortcut = EncryptedPushPlugin.GROUP_SHORTCUT_PREFIX + group;
            // Opens the group, should a launcher list the shortcut.
            Intent openGroup = new Intent(this, MainActivity.class)
                .setAction(EncryptedPushPlugin.ACTION_OPEN_GROUP)
                .putExtra(EncryptedPushPlugin.EXTRA_GROUP, group);
            ShortcutInfoCompat.Builder info = new ShortcutInfoCompat.Builder(this, shortcut)
                .setShortLabel(title).setIcon(icon).setPerson(sender).setLongLived(true)
                .setIntent(openGroup);
            // Android 13 keeps it out of the launcher's menu, where the app's quick actions belong.
            if (Build.VERSION.SDK_INT >= 33) info.setExcludedFromSurfaces(ShortcutInfoCompat.SURFACE_LAUNCHER);
            try {
                ShortcutManagerCompat.pushDynamicShortcut(this, info.build());
                builder.setShortcutId(shortcut);
            } catch (IllegalStateException locked) {
                // No shortcuts before the first unlock after a restart: the picture shows beside
                // the text then.
            }
        }
        // The user's own name is never shown: nobody answers a notification from a group.
        Person user = new Person.Builder().setName(getString(R.string.app_name)).build();
        builder.setLargeIcon(picture)
            .setStyle(new NotificationCompat.MessagingStyle(user)
                .addMessage(body, System.currentTimeMillis(), sender));
    }
}
