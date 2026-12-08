import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * One project, two store apps. APP_VARIANT=customer (default) builds "VyapaarMate";
 * APP_VARIANT=business builds "VyapaarMate Business". Web is only for checking screens here.
 */
type Variant = "customer" | "business";
const variant: Variant = process.env.APP_VARIANT === "business" ? "business" : "customer";

const APPS = {
  customer: { name: "VyapaarMate", identity: "com.pshrinnovex.vyapaarmate" },
  business: { name: "VyapaarMate Business", identity: "com.pshrinnovex.vyapaarmate.business" },
} as const;

const { name, identity } = APPS[variant];
/** The website whose links the customer app opens. */
const LINK_HOST = "www.vyapaarmate.com";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name,
  slug: "vyapaarmate",
  scheme: identity,
  owner: "pshr_innovex_org",
  version: "1.0.0",
  orientation: "default",
  platforms: ["ios", "android", "web"],
  icon: "./assets/brand/icon.png",
  userInterfaceStyle: "light",
  runtimeVersion: "1.0.0",
  ios: {
    bundleIdentifier: identity,
    buildNumber: "1",
    supportsTablet: true,
    // The customer app opens the website's password reset links (served by /.well-known/apple-app-site-association).
    associatedDomains: variant === "customer" ? [`applinks:${LINK_HOST}`] : [],
    infoPlist: {
      UIApplicationSupportsIndirectInputEvents: true,
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
        NSAllowsLocalNetworking: false,
      },
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypeName",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypeEmailAddress",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePhoneNumber",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePhysicalAddress",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePreciseLocation",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePurchaseHistory",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypeUserID",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        // The app's own random device id and its push token (src/sync/storage.ts, src/sync/push.ts).
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypeDeviceID",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
        // Shop, item and profile photos people choose to upload (src/sync/upload.ts).
        {
          NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePhotosorVideos",
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
        },
      ],
    },
  },
  android: {
    package: identity,
    versionCode: 1,
    allowBackup: false,
    intentFilters: [
      {
        action: "VIEW",
        category: ["BROWSABLE", "DEFAULT"],
        data: [{ scheme: identity, host: "oauth2redirect" }],
      },
      // Back from a payment page (src/sync/billing.ts RETURN_URL); the result is read from the server.
      {
        action: "VIEW",
        category: ["BROWSABLE", "DEFAULT"],
        data: [{ scheme: identity, host: "payment" }],
      },
      // The customer app opens the website's password reset links (verified by /.well-known/assetlinks.json).
      ...(variant === "customer"
        ? [{ action: "VIEW", autoVerify: true, category: ["BROWSABLE", "DEFAULT"], data: [{ scheme: "https", host: LINK_HOST, pathPrefix: "/reset-password/new" }] }]
        : []),
    ],
    adaptiveIcon: {
      backgroundColor: "#F3F6EF",
      foregroundImage: "./assets/brand/adaptive-foreground.png",
      monochromeImage: "./assets/brand/adaptive-monochrome.png",
    },
    // CAMERA (QR scanning, photos) and VIBRATE (haptics) are used now; everything else stays blocked.
    // Photos come through the system photo picker, which needs no storage permission.
    blockedPermissions: [
      "android.permission.ACCESS_ADSERVICES_AD_ID",
      "android.permission.READ_CONTACTS",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.READ_MEDIA_AUDIO",
      "android.permission.READ_MEDIA_IMAGES",
      "android.permission.READ_MEDIA_VIDEO",
      "android.permission.RECORD_AUDIO",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-router",
    "./plugins/with-optional-android-location",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#000000",
        image: "./assets/brand/mark-on-dark.png",
        imageWidth: 96,
        dark: { backgroundColor: "#000000", image: "./assets/brand/mark-on-dark.png" },
      },
    ],
    ["expo-secure-store", { faceIDPermission: false }],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "VyapaarMate uses your location only when you ask to sort nearby businesses or confirm a service address.",
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        motionUsagePermission: false,
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission:
          variant === "business"
            ? "VyapaarMate Business uses the camera to scan QR codes and to take photos of your shop and items."
            : "VyapaarMate uses the camera to scan a shop's QR code.",
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "VyapaarMate opens your photos only when you choose one to upload.",
        cameraPermission: "VyapaarMate uses the camera when you take a photo to upload.",
        microphonePermission: false,
      },
    ],
    ["expo-notifications", { color: "#06702A", defaultChannel: "orders" }],
    [
      "expo-build-properties",
      {
        ios: {
          deploymentTarget: "16.4",
          privacyManifestAggregationEnabled: true,
        },
      },
    ],
    ["./plugins/with-strict-mobile-callback", { scheme: identity }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    eas: {
      projectId: "a61afeb8-4746-4441-8b97-e09044fcaef0",
    },
    variant,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "https://vyapaarmate.in",
  },
});
