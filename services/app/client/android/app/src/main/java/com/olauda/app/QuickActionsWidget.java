package com.olauda.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

/** Shortcuts work immediately after placement, without syncing any group data. */
public final class QuickActionsWidget extends AppWidgetProvider {
    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        // Labels of another language can take another number of lines.
        if (Intent.ACTION_LOCALE_CHANGED.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, QuickActionsWidget.class)));
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id, manager.getAppWidgetOptions(id));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id, options);
    }

    private static void update(Context context, AppWidgetManager manager, int id, Bundle options) {
        int shortest = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
        int tallest = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, shortest);
        int narrow = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        int wide = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, narrow);
        RemoteViews portrait = actions(context, narrow, tallest);
        manager.updateAppWidget(id, shortest == tallest && narrow == wide ? portrait :
            new RemoteViews(actions(context, wide, shortest), portrait));
    }

    private static RemoteViews actions(Context context, int width, int height) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_actions);
        float scale = context.getResources().getConfiguration().fontScale;
        float column = (width - 16) / 3f;
        float labelSize = Math.min(14, column / (5 * scale));
        // Every label takes the lines of the longest, so the icons stay level and centered.
        int lines = 1;
        for (int label : new int[] { R.string.shortcut_new_task, R.string.widget_scan, R.string.shortcut_new_note }) {
            lines = Math.max(lines, linesOf(context, context.getString(label), labelSize, column));
        }
        if (height < 74 + 18 * lines * scale || labelSize < 10) labelSize = 0;
        bind(context, views, R.id.action_task, R.id.label_task, "NEW_TASK", labelSize, lines);
        bind(context, views, R.id.action_scan, R.id.label_scan, "SCAN_DOCUMENTS", labelSize, lines);
        bind(context, views, R.id.action_note, R.id.label_note, "NEW_NOTE", labelSize, lines);
        return views;
    }

    /** One line or two, which is all a label may take. */
    private static int linesOf(Context context, String label, float size, float width) {
        DisplayMetrics metrics = context.getResources().getDisplayMetrics();
        TextPaint paint = new TextPaint();
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        paint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, size, metrics));
        int available = Math.max(1, (int) (width * metrics.density));
        return Math.min(2, StaticLayout.Builder.obtain(label, 0, label.length(), paint, available).build().getLineCount());
    }

    private static void bind(Context context, RemoteViews views, int button, int label, String action,
            float labelSize, int lines) {
        Intent intent = new Intent(context, MainActivity.class).setAction(AppActionsPlugin.ACTION_PREFIX + action);
        views.setOnClickPendingIntent(button, PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE));
        views.setViewVisibility(label, labelSize == 0 ? View.GONE : View.VISIBLE);
        if (labelSize == 0) return;
        views.setTextViewTextSize(label, TypedValue.COMPLEX_UNIT_SP, labelSize);
        views.setInt(label, "setLines", lines);
    }
}
