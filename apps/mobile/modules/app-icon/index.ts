import { requireOptionalNativeModule } from "expo";

/**
 * The icon on the phone's home screen, switched between the ones built into the app
 * (plugins/with-app-icons.js). Phones take no icon from the internet: a theme added later needs a new
 * app version. `""` is the everyday icon. src/sync/home-icon.ts decides when.
 */
interface AppIconModule {
  /** The themes this app was built with, and the one on the home screen now. */
  state(): Promise<{ icons: string[]; current: string }>;
  /** iPhone: changes it now; iOS shows its own message. */
  change?(icon: string): Promise<void>;
  /**
   * Android: changes it when the person next leaves the app, because Android closes an app whose icon
   * changes while it is open. Null waits for nothing.
   */
  changeOnLeaving?(icon: string | null): void;
}

/** Null on the web, in Expo Go and in tests. */
export default requireOptionalNativeModule<AppIconModule>("VyapaarMateAppIcon");
