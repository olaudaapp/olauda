package com.olauda.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Shader;
import android.graphics.Typeface;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * A group's picture for its notifications (PushService), round as the app shows it
 * (BaseAvatar.vue): the uploaded one, or its initial on a colour picked by its name
 * (common/utils/avatarColor.ts).
 */
final class GroupPicture {
    private static final int[] COLORS = {
        0xFFAA47BD, 0xFF7B1FA2, 0xFF77919D, 0xFF455A65, 0xFFEC417A,
        0xFFC1175C, 0xFF0388D2, 0xFF0098A7, 0xFFEF6C00, 0xFFF6511E,
    };
    private static final int FALLBACK_COLOR = 0xFF777777;
    private static final int SIZE = 256;
    private static final int TIMEOUT_MS = 8000;

    private GroupPicture() {}

    /** Blocks while it downloads: FirebaseMessagingService calls in on a thread of its own. */
    static Bitmap load(String url, String name) {
        Bitmap picture = url == null ? null : download(url);
        return picture != null ? round(picture) : initial(name);
    }

    private static Bitmap download(String url) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(false);
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            try (InputStream body = connection.getInputStream()) {
                return BitmapFactory.decodeStream(body);
            }
        } catch (Exception unavailable) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /** Scaled to fill the circle, cut off where it overflows, like object-cover. */
    private static Bitmap round(Bitmap picture) {
        float scale = (float) SIZE / Math.min(picture.getWidth(), picture.getHeight());
        Matrix fill = new Matrix();
        fill.setScale(scale, scale);
        fill.postTranslate((SIZE - picture.getWidth() * scale) / 2, (SIZE - picture.getHeight() * scale) / 2);
        BitmapShader shader = new BitmapShader(picture, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        shader.setLocalMatrix(fill);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setShader(shader);
        return circle(paint);
    }

    private static Bitmap initial(String name) {
        boolean unnamed = name == null || name.isEmpty();
        Paint background = new Paint(Paint.ANTI_ALIAS_FLAG);
        background.setColor(unnamed ? FALLBACK_COLOR
            : COLORS[(int) ((fnv1a(name.toLowerCase(Locale.ROOT)) & 0xFFFFFFFFL) % COLORS.length)]);
        Bitmap bitmap = circle(background);
        String letter = unnamed ? "?"
            : name.substring(0, name.offsetByCodePoints(0, 1)).toUpperCase(Locale.ROOT);
        Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        text.setColor(Color.WHITE);
        text.setTypeface(Typeface.DEFAULT_BOLD);
        text.setTextSize(SIZE * 3 / 5f);
        Rect bounds = new Rect();
        text.getTextBounds(letter, 0, letter.length(), bounds);
        new Canvas(bitmap).drawText(letter, (SIZE - bounds.width()) / 2f - bounds.left,
            (SIZE + bounds.height()) / 2f - bounds.bottom, text);
        return bitmap;
    }

    private static Bitmap circle(Paint paint) {
        Bitmap bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        new Canvas(bitmap).drawCircle(SIZE / 2f, SIZE / 2f, SIZE / 2f, paint);
        return bitmap;
    }

    /** Over UTF-16 code units, as JavaScript's charCodeAt counts them. */
    private static int fnv1a(String value) {
        int hash = 0x811c9dc5;
        for (int i = 0; i < value.length(); i++) {
            hash ^= value.charAt(i);
            hash *= 0x01000193;
        }
        return hash;
    }
}
