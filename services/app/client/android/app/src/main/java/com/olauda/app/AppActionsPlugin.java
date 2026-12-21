package com.olauda.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hands the web app the quick actions of the launcher icon (res/xml/shortcuts.xml) as an
 * {@code action} event (src/shell/composables/useNativeActions.ts), retained until it listens, as
 * on a cold start. {@code pickFiles} opens the system's picker for files the user hands over
 * without having selected anything in the page, which the web view's own picker requires.
 */
@CapacitorPlugin(name = "AppActions")
public class AppActionsPlugin extends Plugin {
    private static final String ACTION_PREFIX = "com.olauda.app.action.";

    /** What the web app's picker accepts (src/modules/tasks/utils/acceptedFiles.ts). */
    private static final String[] PICKABLE_TYPES = {
        "image/*",
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };

    private final ExecutorService copying = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        performAction(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        performAction(intent);
    }

    /**
     * NEW_TASK becomes {@code new-task}. The intent is used up, so the same one delivered again
     * (Capacitor hands the launch intent over twice, a restored activity once more) runs nothing.
     */
    private void performAction(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            intent.setAction(Intent.ACTION_MAIN);
            if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) receiveShare(intent, action);
            return;
        }
        if (action == null || !action.startsWith(ACTION_PREFIX)) return;
        intent.setAction(Intent.ACTION_MAIN);
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String kind = action.substring(ACTION_PREFIX.length()).toLowerCase(Locale.ROOT).replace('_', '-');
        JSObject data = new JSObject();
        data.put("kind", kind);
        notifyListeners("action", data, true);
    }

    /** A restored activity gets the intent that started it once more. */
    static void forgetLaunchAction(Intent intent) {
        String action = intent.getAction();
        if (action != null && (action.startsWith(ACTION_PREFIX) || Intent.ACTION_SEND.equals(action)
                || Intent.ACTION_SEND_MULTIPLE.equals(action))) intent.setAction(Intent.ACTION_MAIN);
    }

    private void receiveShare(Intent intent, String action) {
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            List<Uri> streams = androidx.core.content.IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (streams != null) uris.addAll(streams);
        } else {
            Uri stream = androidx.core.content.IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (stream != null) uris.add(stream);
        }
        ClipData clip = intent.getClipData();
        if (uris.isEmpty() && clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
        }
        // The sender cannot use the exported activity to read private app files.
        String ownProvider = getContext().getPackageName() + ".fileprovider";
        uris.removeIf(uri -> uri == null || !"content".equals(uri.getScheme()) || ownProvider.equals(uri.getHost()));
        copying.execute(() -> {
            File folder = new File(getContext().getCacheDir(), "share-" + UUID.randomUUID());
            JSObject result = keep(uris.size() <= 12 ? uris : new ArrayList<>(), folder);
            getActivity().runOnUiThread(() -> notifyListeners("share", result, true));
        });
    }

    @PluginMethod
    public void pickFiles(PluginCall call) {
        Intent picker = new Intent(Intent.ACTION_GET_CONTENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, PICKABLE_TYPES)
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, picker, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        if (result.getResultCode() == Activity.RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
        }
        copying.execute(() -> call.resolve(keep(uris)));
    }

    /**
     * Copies the picked files into a folder of their own in the cache, which the web view reads
     * them from. The next pick clears the last one's.
     */
    private JSObject keep(List<Uri> uris) {
        File root = new File(getContext().getCacheDir(), "picked");
        deleteRecursively(root);
        return keep(uris, root);
    }

    private JSObject keep(List<Uri> uris, File root) {
        ContentResolver resolver = getContext().getContentResolver();
        JSArray files = new JSArray();
        for (Uri uri : uris) {
            File folder = new File(root, UUID.randomUUID().toString());
            if (!folder.mkdirs()) continue;
            String name = displayName(resolver, uri);
            if (name.isEmpty() || name.equals(".") || name.equals("..")) continue;
            File target = new File(folder, name);
            try (InputStream in = resolver.openInputStream(uri); OutputStream out = new FileOutputStream(target)) {
                if (in == null) continue;
                byte[] buffer = new byte[64 * 1024];
                int read;
                long size = 0;
                while ((read = in.read(buffer)) != -1) {
                    // Bound cache use before the app resizes photos for upload.
                    size += read;
                    if (size > 32L * 1024 * 1024) throw new IOException("File too large");
                    out.write(buffer, 0, read);
                }
            } catch (IOException | SecurityException e) {
                target.delete();
                continue;
            }
            String type;
            try {
                type = resolver.getType(uri);
            } catch (RuntimeException ignored) {
                type = null;
            }
            JSObject file = new JSObject();
            file.put("path", Uri.fromFile(target).toString());
            file.put("name", name);
            file.put("type", type != null ? type : "application/octet-stream");
            files.put(file);
        }
        JSObject result = new JSObject();
        result.put("files", files);
        return result;
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                // A name is only ever a name here, never a way into another folder.
                if (name != null && !name.isEmpty()) return new File(name).getName();
            }
        } catch (RuntimeException ignored) {
            // Some providers answer no queries; the file still has a name below.
        }
        return "file";
    }

    private static void deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteRecursively(child);
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }
}
