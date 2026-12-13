package com.olauda.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own native code, registered before the bridge loads.
        registerPlugin(AuthSessionPlugin.class);
        registerPlugin(HapticsPlugin.class);
        registerPlugin(EncryptedPushPlugin.class);
        // A restored activity gets the tap that started it once more.
        if (savedInstanceState != null) getIntent().removeExtra(EncryptedPushPlugin.EXTRA_TARGET);
        super.onCreate(savedInstanceState);
    }
}
