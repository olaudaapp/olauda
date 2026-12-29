package com.olauda.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Whose widgets these are and what they fetch their timelines with (WidgetRefreshJob). The token
 * lies beside the timelines, as it opens nothing else, and neither leaves the device in a backup.
 */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {
    static SharedPreferences storage(Context context) {
        return context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    /** What the user changed in the app shows once they look at the Home Screen. */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        WidgetRefreshJob.schedule(getContext(), true);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        Context context = getContext();
        String account = call.getString("account", "");
        // Every widget shows the group open last.
        String current = call.getString("currentGroupId");
        String group = current == null ? "" : current;
        SchoolWidget.worker.execute(() -> {
            SharedPreferences storage = storage(context);
            boolean otherAccount = !account.equals(storage.getString("account", ""));
            boolean otherGroup = otherAccount || !group.equals(storage.getString("group", ""));
            SharedPreferences.Editor editor = storage.edit();
            if (otherAccount) editor.clear().putString("account", account);
            if (otherGroup) editor.putString("group", group);
            boolean installed = false;
            for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) {
                if (kind.ids(context).length > 0) installed = true;
                if (otherGroup) editor.remove(kind.key);
            }
            editor.apply();
            if (otherGroup) {
                for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) kind.refresh(context, kind.ids(context));
                WidgetRefreshJob.schedule(context, true);
            }
            call.resolve(new JSObject().put("installed", installed)
                .put("token", storage.getString("token", null)));
        });
    }

    @PluginMethod
    public void connect(PluginCall call) {
        Context context = getContext();
        String account = call.getString("account", "");
        String token = call.getString("token");
        String url = call.getString("url");
        String language = call.getString("language");
        if (account.isEmpty() || token == null || url == null || language == null) {
            call.reject("Missing widget access");
            return;
        }
        SchoolWidget.worker.execute(() -> {
            SharedPreferences storage = storage(context);
            if (account.equals(storage.getString("account", ""))) {
                storage.edit().putString("token", token).putString("url", url)
                    .putString("language", language).apply();
                WidgetRefreshJob.schedule(context, true);
            }
            call.resolve();
        });
    }
}
