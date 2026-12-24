import { routes } from "@/routes";
import { goBack } from "@/screens/business/forms";
import { WaitingList } from "@/screens/waiting-list";

/** BA11 Put my shop on the list: from the registration, for a shop where VyapaarMate isn't open yet. */
export default function ShopWaitingList() {
  return <WaitingList kind="shop" from="join" onDone={() => goBack(routes.business.register)} />;
}
