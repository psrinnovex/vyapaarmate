// The app runtime: one sync device, sign-in, uploads, push. Details: src/sync/README.md.
// Screens read and change data through the shared engine's hooks, re-exported here.
export { useSnapshot, useClient, useWorld, useSyncEvents, useNow } from "@shared/sync/react";
export { API_URL, SYNC_MODE, VARIANT, MEDIA_BASE, type Variant } from "./config";
export { SyncRoot } from "./provider";
export { useHere, saveHere, loadHere, type Here } from "./here";
export { follow, restartSync, refresh, scopeFor, authHeaders, startRuntime, remoteLink } from "./runtime";
export {
  useAccount,
  useFollow,
  currentAccount,
  refreshAccount,
  requestCode,
  confirmCode,
  codeRoutes,
  useCodeRoutes,
  codesByEmail,
  type CodeRoutes,
  passwordSignIn,
  signOut,
  requestEmailCode,
  confirmEmailCode,
  requestReset,
  resetPassword,
  deleteAccount,
  deletionPlan,
  sendDeletionCode,
  checkDeletionCode,
  confirmDeletion,
  type DeletionPlan,
  listDevices,
  signOutDevice,
  type SignedInDevice,
  becomeOwnerOf,
  listBusinesses,
  switchBusiness,
  signedInPhone,
  isBusiness,
  useBusinessId,
  useClock,
  api,
  ApiError,
  DEMO_CUSTOMER,
  DEMO_OWNER,
  type Account,
  type Scope,
  type CodePurpose,
} from "./account";
export { pickPhoto, pickDocument, shrinkPhoto, uploadMedia, sendMedia, usePhotoUpload, UploadError, type Picked, type Purpose, type PhotoUploadState, type Uploaded } from "./upload";
export { askForNotifications, registerPushToken, unregisterPushToken, notificationsAllowed, notificationHref, useNotificationTaps } from "./push";
export { prefs } from "./storage";
export { APP_VERSION, useUpdateLink, useUpdateRequired } from "./version";
export { hideNotice, useBars, usePlatform, usePlatformUpdates } from "./platform";
export { useEntry, type Entry } from "./launch";
export { askInvited, useClosed, useInvited, useMayCome } from "./invited";
export { billing, billingDate, openPage, openPayment, RETURN_URL, useBillingSummary, type BillingSummary, type Quote } from "./billing";
