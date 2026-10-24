package com.olauda.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own native code, registered before the bridge loads.
        registerPlugin(AuthSessionPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
