package com.olauda.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import com.olauda.app.SchoolWidget.Kind;
import java.text.NumberFormat;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetViews {
    private final Context context;
    private final Kind kind;
    private final int id;
    private final JSONObject frame;
    private final String path;

    WidgetViews(Context context, Kind kind, int id, JSONObject frame) {
        this.context = context;
        this.kind = kind;
        this.id = id;
        this.frame = frame;
        this.path = frame != null ? frame.optString("path") : "";
    }

    RemoteViews sized(Bundle sizes) {
        int narrow = sizes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        int wide = sizes.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, narrow);
        int shortHeight = sizes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140);
        int tallHeight = sizes.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, shortHeight);
        RemoteViews portrait = render(narrow, tallHeight);
        if (wide == narrow && shortHeight == tallHeight) return portrait;
        return new RemoteViews(render(wide, shortHeight), portrait);
    }

    private RemoteViews render(int width, int height) {
        int inset = Math.min(width, height) < 144 ? 12 : 16;
        float scale = context.getResources().getConfiguration().fontScale;
        RemoteViews view = content((int) ((width - inset * 2) / scale), (int) ((height - inset * 2) / scale));
        int padding = Math.round(context.getResources().getDisplayMetrics().density * inset);
        view.setViewPadding(R.id.widget, padding, padding, padding, padding);
        return view;
    }

    private RemoteViews content(int width, int height) {
        boolean needsApp = frame == null || frame.optBoolean("expired");
        JSONArray rows = needsApp ? null : frame.optJSONArray("rows");
        if (!needsApp && frame.has("days")) {
            int days = frame.optInt("days");
            RemoteViews view = panel(R.layout.widget_holidays, path);
            view.setTextViewText(R.id.days, NumberFormat.getIntegerInstance().format(days));
            view.setTextViewText(R.id.unit, context.getString(days == 1 ? R.string.widget_day : R.string.widget_days));
            int numberSize = Math.min(days > 99 ? 38 : 48, Math.max(26, height - 54));
            if (days > 99 && width < 105) numberSize = Math.min(numberSize, 28);
            view.setTextViewTextSize(R.id.days, TypedValue.COMPLEX_UNIT_SP, numberSize);
            view.setTextViewText(R.id.title, frame.optString("heading"));
            optional(view, R.id.detail, height >= 100 ? frame.optString("detail") : "");
            return view;
        }
        JSONObject holidays = needsApp ? null : frame.optJSONObject("holidays");
        if (holidays != null || rows == null || rows.length() == 0) {
            JSONObject note = needsApp ? null : frame.optJSONObject("note");
            RemoteViews view = panel(R.layout.widget_focus, path);
            view.setTextViewText(R.id.heading, context.getString(kind.title));
            view.setTextViewText(R.id.title, needsApp ? context.getString(R.string.widget_open)
                : holidays != null ? holidays.optString("title")
                : frame.optString("heading", context.getString(kind.empty)));
            // A launcher can reapply this layout over the last signed-in view.
            optional(view, R.id.detail, holidays != null ? holidays.optString("detail")
                : note != null ? note.optString("text") : "");
            optional(view, R.id.time, "");
            view.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_SP, 16);
            return view;
        }

        boolean schedule = kind == Kind.SCHEDULE;
        String heading = schedule ? frame.optString("heading") : context.getString(kind.title);
        int rowHeight = schedule && (width < 270 || height >= 232) ? 42 : 28;
        int capacity = Math.min(5, (height - 22) / rowHeight);
        if (width < 200 || capacity < 2) {
            JSONObject first = rows.optJSONObject(0);
            RemoteViews view = panel(R.layout.widget_focus, first.optString("path"));
            if (!schedule) heading = first.optString("label");
            else if (first.optBoolean("active")) heading = context.getString(R.string.widget_now);
            view.setTextViewText(R.id.heading, heading);
            view.setTextViewText(R.id.title, first.optString("title"));
            int titleSize = Math.max(14, Math.min(20, width / 6));
            view.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_SP, titleSize);
            optional(view, R.id.detail, schedule && height < 80 ? "" : first.optString("detail"));
            optional(view, R.id.time, schedule ? first.optString("label") : "");
            return view;
        }

        RemoteViews view = panel(R.layout.widget_agenda, path);
        view.setTextViewText(R.id.heading, heading);
        view.removeAllViews(R.id.rows);
        int count = Math.min(capacity, rows.length());
        boolean twoLines = height - 22 >= count * 42;
        for (int i = 0; i < count; i++) {
            JSONObject row = rows.optJSONObject(i);
            RemoteViews line = new RemoteViews(context.getPackageName(), R.layout.widget_row);
            line.setTextViewText(R.id.title, row.optString("title"));
            String detail = row.optString("detail");
            optional(line, R.id.detail, twoLines ? detail : "");
            optional(line, R.id.room, !twoLines && schedule ? detail : "");
            if (!schedule) line.setViewVisibility(R.id.rail, View.GONE);
            // Set from resources, never as colors, so the launcher follows a change to dark mode.
            boolean active = row.optBoolean("active");
            optional(line, R.id.time, active ? "" : row.optString("label"));
            optional(line, R.id.time_active, active ? row.optString("label") : "");
            if (active) {
                line.setImageViewResource(R.id.rail, R.drawable.widget_rail_active);
                line.setContentDescription(R.id.rail, context.getString(R.string.widget_now));
            }
            line.setOnClickPendingIntent(R.id.row, open(row.optString("path"), i + 1));
            view.addView(R.id.rows, line);
        }
        return view;
    }

    private RemoteViews panel(int layout, String target) {
        RemoteViews view = new RemoteViews(context.getPackageName(), layout);
        view.setOnClickPendingIntent(R.id.widget, open(target, layout == R.layout.widget_focus ? 1 : 0));
        return view;
    }

    private static void optional(RemoteViews view, int field, String text) {
        view.setViewVisibility(field, text.isEmpty() ? View.GONE : View.VISIBLE);
        view.setTextViewText(field, text);
    }

    private PendingIntent open(String target, int row) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(AppActionsPlugin.ACTION_PREFIX + "WIDGET").putExtra("path", target);
        // PendingIntent ignores extras for identity. Each row needs its own destination.
        return PendingIntent.getActivity(context, id * 10 + row, intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
