/// <reference types="@capacitor-firebase/messaging" />
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gileadHealthcareServices.app',
  appName: 'gilead-healthcare-services',
  webDir: 'out',
  server: {
      "iosScheme": "https",
      "hostname": "localhost"
    },
  plugins: {
    FirebaseMessaging: {
      // show push banners even while the app is open (iOS)
      presentationOptions: ['alert', 'badge', 'sound'],
    },
  },
  experimental: {
    ios: {
      spm: {
        // avoids a SwiftPM package-identity clash with Firebase (see plugin README)
        packageOptions: { '@capacitor-firebase/messaging': { symlink: true } },
      },
    },
  },

};

export default config;
