import type { ConfigContext, ExpoConfig } from "expo/config";

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosBundleIdentifier = env("IOS_BUNDLE_IDENTIFIER") ?? "cool.sink";
  const iosShareExtensionBundleIdentifier =
    env("IOS_SHARE_EXTENSION_BUNDLE_IDENTIFIER") ??
    `${iosBundleIdentifier}.share`;
  const iosAppGroupIdentifier =
    env("IOS_APP_GROUP_IDENTIFIER") ?? `group.${iosBundleIdentifier}`;
  const androidPackage = env("ANDROID_PACKAGE") ?? "cool.sink";
  const appleTeamId = env("APPLE_TEAM_ID");

  return {
    ...config,
    name: "Sink",
    slug: "sink",
    version: "2.0.0",
    orientation: "default",
    icon: "./assets/images/sink-icon.png",
    scheme: "sink",
    userInterfaceStyle: "automatic",
    ios: {
      supportsTablet: true,
      bundleIdentifier: iosBundleIdentifier,
      buildNumber: "38",
      ...(appleTeamId ? { appleTeamId } : {}),
      icon: "./assets/images/sink-icon.png",
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSAppTransportSecurity: {
          NSAllowsLocalNetworking: true,
        },
      },
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyCollectedDataTypes: [],
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1", "1C8F.1"],
          },
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
            NSPrivacyAccessedAPITypeReasons: ["C617.1"],
          },
          {
            NSPrivacyAccessedAPIType:
              "NSPrivacyAccessedAPICategorySystemBootTime",
            NSPrivacyAccessedAPITypeReasons: ["35F9.1"],
          },
        ],
      },
    },
    android: {
      package: androidPackage,
      versionCode: 20000,
      adaptiveIcon: {
        backgroundColor: "#060608",
        backgroundImage: "./assets/images/android-icon-background.png",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
      blockedPermissions: [
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.RECORD_AUDIO",
        "android.permission.USE_BIOMETRIC",
        "android.permission.USE_FINGERPRINT",
        "android.permission.WRITE_EXTERNAL_STORAGE",
      ],
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          backgroundColor: "#060608",
          image: "./assets/images/splash-icon.png",
          imageWidth: 96,
        },
      ],
      [
        "expo-secure-store",
        {
          faceIDPermission: false,
        },
      ],
      "expo-sharing",
      [
        "expo-share-intent",
        {
          iosActivationRules: {
            NSExtensionActivationSupportsWebURLWithMaxCount: 1,
            NSExtensionActivationSupportsWebPageWithMaxCount: 1,
            NSExtensionActivationSupportsText: true,
          },
          iosShareExtensionName: "Sink Share",
          iosShareExtensionBundleIdentifier,
          iosAppGroupIdentifier,
          androidIntentFilters: ["text/*"],
        },
      ],
      "@react-native-community/datetimepicker",
      [
        "expo-image-picker",
        {
          photosPermission:
            "Sink uses your photo library to upload OpenGraph preview images and custom favicons for your short links.",
          microphonePermission: false,
        },
      ],
      [
        "expo-camera",
        {
          cameraPermission:
            "Sink uses the camera to scan instance connection QR codes.",
          microphonePermission: false,
          recordAudioAndroid: false,
        },
      ],
      "./plugins/with-android-local-cleartext",
      "./plugins/with-sync-ios-extension",
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
  };
};
