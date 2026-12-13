import type { CapacitorConfig } from '@capacitor/cli';

// The iOS and Android apps wrap the build made with VITE_CLIENT=native. They
// sign in in the system's browser for signing in, which hands the
// App/Universal Link `${VITE_APP_URL}/app/callback` straight back (see
// src/api/nativeSession.ts and the AuthSession plugin the apps bring
// themselves). The debug builds are `com.olauda.app.debug`
// (android/app/build.gradle, the Debug configuration of the Xcode project).
const config: CapacitorConfig = {
  appId: 'com.olauda.app',
  appName: 'Olauda',
  webDir: 'dist',
  // The bridge carries a notification key and native session credentials.
  loggingBehavior: 'none',
  plugins: {
    // The app draws under the system bars (viewport-fit=cover) and keeps its
    // content clear of them with env(safe-area-inset-*).
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
