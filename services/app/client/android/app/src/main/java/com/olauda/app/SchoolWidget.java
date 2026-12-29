package com.olauda.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Each provider shares one timeline across all its sizes, including while Olauda is closed. */
public abstract class SchoolWidget extends AppWidgetProvider {
    static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final String ADVANCE = "com.olauda.app.ADVANCE_WIDGET";

    public static final class Holidays extends SchoolWidget {
        public Holidays() { super(Kind.HOLIDAYS); }
    }

    public static final class Schedule extends SchoolWidget {
        public Schedule() { super(Kind.SCHEDULE); }
    }

    public static final class Tasks extends SchoolWidget {
        public Tasks() { super(Kind.TASKS); }
    }

    private final Kind kind;

    private SchoolWidget(Kind kind) {
        this.kind = kind;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ADVANCE.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_LOCALE_CHANGED.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_OPTIONS_CHANGED.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_DISABLED.equals(action)) {
            PendingResult pending = goAsync();
            worker.execute(() -> {
                try {
                    kind.refresh(context, kind.ids(context));
                    // When one is added, after a restart, and every `updatePeriodMillis`.
                    if (AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)) {
                        WidgetRefreshJob.schedule(context, false);
                    }
                } finally {
                    pending.finish();
                }
            });
        } else {
            super.onReceive(context, intent);
        }
    }

    enum Kind {
        HOLIDAYS("holidays", Holidays.class, R.string.widget_holidays, R.string.widget_holidays_empty),
        SCHEDULE("schedule", Schedule.class, R.string.widget_schedule, R.string.widget_schedule_empty),
        TASKS("tasks", Tasks.class, R.string.widget_tasks, R.string.widget_tasks_empty);

        final String key;
        final Class<? extends SchoolWidget> provider;
        final int title;
        final int empty;

        Kind(String key, Class<? extends SchoolWidget> provider, int title, int empty) {
            this.key = key;
            this.provider = provider;
            this.title = title;
            this.empty = empty;
        }

        int[] ids(Context context) {
            return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, provider));
        }

        void refresh(Context context, int[] ids) {
            AlarmManager alarms = context.getSystemService(AlarmManager.class);
            PendingIntent next = PendingIntent.getBroadcast(context, 0,
                new Intent(context, provider).setAction(ADVANCE), PendingIntent.FLAG_IMMUTABLE);
            alarms.cancel(next);
            if (ids.length == 0) {
                WidgetsPlugin.storage(context).edit().remove(key).apply();
                return;
            }

            JSONObject frame = null;
            String saved = WidgetsPlugin.storage(context).getString(key, null);
            if (saved != null) {
                try {
                    JSONObject timeline = new JSONObject(saved);
                    SimpleDateFormat clock = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US);
                    clock.setTimeZone(TimeZone.getTimeZone(timeline.getString("timeZone")));
                    String now = clock.format(new Date());
                    JSONArray entries = timeline.getJSONArray("entries");
                    for (int i = 0; i < entries.length(); i++) {
                        JSONObject candidate = entries.getJSONObject(i);
                        String at = candidate.getString("at");
                        if (at.compareTo(now) > 0) {
                            // No exact alarm permission and no reason to wake a sleeping phone.
                            Date date = clock.parse(at);
                            if (date != null) alarms.set(AlarmManager.RTC, date.getTime(), next);
                            break;
                        }
                        frame = candidate;
                    }
                } catch (JSONException | ParseException ignored) {
                    // A timeline from another app version can be replaced on the next visit.
                    frame = null;
                }
            }
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            for (int id : ids) {
                Bundle sizes = manager.getAppWidgetOptions(id);
                manager.updateAppWidget(id, new WidgetViews(context, this, id, frame).sized(sizes));
            }
        }
    }
}
