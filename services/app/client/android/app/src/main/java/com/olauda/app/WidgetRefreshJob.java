package com.olauda.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.text.format.DateFormat;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Fetches what the installed widgets show, so a cancelled lesson reaches them without anyone
 * opening the app. The token (WidgetsPlugin.connect) opens nothing but these timelines.
 */
public class WidgetRefreshJob extends JobService {
    private static final int ID = 1;
    private static final int TIMEOUT_MS = 10_000;
    private static final ExecutorService network = Executors.newSingleThreadExecutor();

    /** Waits for a connection. `urgent` asks for it right away, even in the background. */
    static void schedule(Context context, boolean urgent) {
        if (WidgetsPlugin.storage(context).getString("token", null) == null || !anyInstalled(context)) return;
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (urgent && Build.VERSION.SDK_INT >= 31
                && jobs.schedule(job(context).setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return;
        // The system allows only so many expedited jobs a day.
        jobs.schedule(job(context).build());
    }

    private static JobInfo.Builder job(Context context) {
        return new JobInfo.Builder(ID, new ComponentName(context, WidgetRefreshJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    private static boolean anyInstalled(Context context) {
        for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) {
            if (kind.ids(context).length > 0) return true;
        }
        return false;
    }

    @Override
    public boolean onStartJob(JobParameters parameters) {
        network.execute(() -> {
            boolean done = true;
            for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) {
                if (kind.ids(this).length > 0) done &= refresh(this, kind);
            }
            jobFinished(parameters, !done);
        });
        return true;
    }

    /** The connection is gone: once there is one again, start over. */
    @Override
    public boolean onStopJob(JobParameters parameters) {
        return true;
    }

    /** Returns false when it is worth another try. */
    private static boolean refresh(Context context, SchoolWidget.Kind kind) {
        SharedPreferences storage = WidgetsPlugin.storage(context);
        String token = storage.getString("token", null);
        String group = storage.getString("group", "");
        if (token == null || group.isEmpty()) return true;
        String url = Uri.parse(storage.getString("url", "")).buildUpon()
            .appendPath(kind.key)
            .appendQueryParameter("groupId", group)
            .appendQueryParameter("language", storage.getString("language", "en"))
            .appendQueryParameter("hour12", String.valueOf(!DateFormat.is24HourFormat(context)))
            .build().toString();

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            int status = connection.getResponseCode();
            String timeline = status == HttpURLConnection.HTTP_OK ? read(connection.getInputStream()) : null;
            // The app deletes on the same thread, so nothing of an account signed out meanwhile stays.
            SchoolWidget.worker.execute(() -> {
                if (!token.equals(storage.getString("token", null))
                        || !group.equals(storage.getString("group", ""))) return;
                if (status == HttpURLConnection.HTTP_UNAUTHORIZED) {
                    // The sign-in ended. The next visit to the app brings a new token.
                    storage.edit().remove("token").apply();
                } else if (status == HttpURLConnection.HTTP_NOT_FOUND) {
                    storage.edit().remove(kind.key).apply();
                    kind.refresh(context, kind.ids(context));
                } else if (timeline != null && !timeline.equals(storage.getString(kind.key, null))) {
                    storage.edit().putString(kind.key, timeline).apply();
                    kind.refresh(context, kind.ids(context));
                }
            });
            return status < 500;
        } catch (IOException unreachable) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String read(InputStream body) throws IOException {
        try (InputStream input = body) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int count; (count = input.read(buffer)) != -1; ) text.write(buffer, 0, count);
            return text.toString("UTF-8");
        }
    }
}
