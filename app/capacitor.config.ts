import type { CapacitorConfig } from '@capacitor/cli';

// The iOS and Android apps wrap the build made with VITE_CLIENT=native. They
// sign in in the system browser and come back through the App/Universal
// Link `${VITE_APP_URL}/app/callback` (see src/api/nativeSession.ts).
const config: CapacitorConfig = {
  appId: 'com.olauda.app',
  appName: 'Olauda',
  webDir: 'dist',
};

export default config;
