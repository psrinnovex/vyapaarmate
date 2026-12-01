# VyapaarMate phone apps

One Expo SDK 57 project (React Native 0.86, expo-router) that builds two store apps:
VyapaarMate (customers, `com.pshrinnovex.vyapaarmate`) and VyapaarMate Business
(`com.pshrinnovex.vyapaarmate.business`), picked by `APP_VARIANT=customer|business`.

The working agreement, boards and run commands are in `docs/native-build.md`. The screen kit is
described in `src/ui/README.md`, the runtime (sync, sign-in, uploads, push) in
`src/sync/README.md`.

- Data: the shared sync engine in `features/sync` (imported through `@shared/*`), against the v2
  API (`docs/backend-v2.md`) or the in-memory demo (`EXPO_PUBLIC_SYNC_MODE=demo`).
- Sign-in: phone code or email and password; the app keeps a bearer token in SecureStore and sends
  no cookies. A fresh install drops any session left in the iOS Keychain.
- Build: `eas build --profile preview` (customer) or `preview-business`; Node 22, Xcode 26.4+ for
  iOS, Android API 36. Build from this folder, not the repository root.
