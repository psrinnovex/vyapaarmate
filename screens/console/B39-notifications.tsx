import { PhoneScreen } from "@/ui/vm";
import { NotificationsLive } from "./parts/B39-notifications-live";
import "./shop-ops.css";

/** B39 Notifications */
export default function ScreenB39Notifications() {
  return (
    <PhoneScreen area="console" pad="48px 18px 0">
      <NotificationsLive />
    </PhoneScreen>
  );
}

export const title = "Notifications";
