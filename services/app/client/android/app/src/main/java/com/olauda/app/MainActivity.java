package com.olauda.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own native code, registered before the bridge loads.
        registerPlugin(AuthSessionPlugin.class);
        registerPlugin(HapticsPlugin.class);
        registerPlugin(EncryptedPushPlugin.class);
        registerPlugin(AppActionsPlugin.class);
        registerPlugin(WidgetsPlugin.class);
        registerPlugin(KeyboardPlugin.class);
        registerPlugin(ExternalLinkPlugin.class);
        // A restored activity gets the tap or quick action that started it once more.
        if (savedInstanceState != null) {
            getIntent().removeExtra(EncryptedPushPlugin.EXTRA_TARGET);
            AppActionsPlugin.forgetLaunchAction(getIntent());
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
