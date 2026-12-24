package com.olauda.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {
    static SharedPreferences storage(Context context) {
        return context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        Context context = getContext();
        String scope = call.getString("scope", "");
        SchoolWidget.worker.execute(() -> {
            SharedPreferences storage = storage(context);
            boolean changed = !scope.equals(storage.getString("scope", ""));
            if (changed) storage.edit().clear().putString("scope", scope).apply();
            JSArray kinds = new JSArray();
            for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) {
                int[] ids = kind.ids(context);
                if (ids.length == 0) continue;
                kinds.put(kind.key);
                if (changed) kind.refresh(context, ids);
            }
            JSObject result = new JSObject();
            result.put("kinds", kinds);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void update(PluginCall call) {
        Context context = getContext();
        String scope = call.getString("scope", "");
        String key = call.getString("kind");
        String timeline = call.getString("timeline");
        SchoolWidget.worker.execute(() -> {
            SharedPreferences storage = storage(context);
            if (!scope.isEmpty() && scope.equals(storage.getString("scope", "")) && timeline != null) {
                for (SchoolWidget.Kind kind : SchoolWidget.Kind.values()) {
                    if (!kind.key.equals(key) || timeline.equals(storage.getString(key, null))) continue;
                    int[] ids = kind.ids(context);
                    if (ids.length == 0) continue;
                    storage.edit().putString(key, timeline).apply();
                    kind.refresh(context, ids);
                }
            }
            call.resolve();
        });
    }
}
